package com.yybeveninglog.app;

import android.content.ContentResolver;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.content.UriPermission;
import android.database.Cursor;
import android.net.Uri;
import android.provider.DocumentsContract;
import android.provider.OpenableColumns;
import android.text.TextUtils;
import java.io.OutputStream;
import java.nio.charset.StandardCharsets;
import java.util.List;

/**
 * Android SAF (Storage Access Framework) 自定义备份目录管理与文件写入助手。
 * 由 DeviceInsightsPlugin 委托调用，负责持久化目录授权、文件创建与 UTF-8 写入。
 */
public final class SafBackupHelper {

    private static final String BACKUP_PREFS_NAME = "backup_export_prefs";
    private static final String KEY_BACKUP_TREE_URI = "treeUri";
    private static final String KEY_BACKUP_DISPLAY_NAME = "displayName";

    private SafBackupHelper() {
    }

    public static final class DirectoryInfo {
        public final String uri;
        public final String displayName;

        public DirectoryInfo(String uri, String displayName) {
            this.uri = uri;
            this.displayName = displayName;
        }
    }

    public static final class SaveResult {
        public final String uri;
        public final String filename;
        public final String locationLabel;

        public SaveResult(String uri, String filename, String locationLabel) {
            this.uri = uri;
            this.filename = filename;
            this.locationLabel = locationLabel;
        }
    }

    public static String normalizeMimeType(String mimeType) {
        String normalized = mimeType;
        if (!TextUtils.isEmpty(normalized) && normalized.contains(";")) {
            normalized = normalized.substring(0, normalized.indexOf(';')).trim();
        }
        if (TextUtils.isEmpty(normalized)) {
            return "application/octet-stream";
        }
        return normalized;
    }

    public static Intent createOpenTreeIntent() {
        Intent intent = new Intent(Intent.ACTION_OPEN_DOCUMENT_TREE);
        intent.addFlags(
                Intent.FLAG_GRANT_READ_URI_PERMISSION
                        | Intent.FLAG_GRANT_WRITE_URI_PERMISSION
                        | Intent.FLAG_GRANT_PERSISTABLE_URI_PERMISSION
                        | Intent.FLAG_GRANT_PREFIX_URI_PERMISSION
        );
        return intent;
    }

    public static Intent createCreateDocumentIntent(String mimeType, String filename) {
        Intent intent = new Intent(Intent.ACTION_CREATE_DOCUMENT);
        intent.addCategory(Intent.CATEGORY_OPENABLE);
        intent.setType(normalizeMimeType(mimeType));
        intent.putExtra(Intent.EXTRA_TITLE, filename);
        return intent;
    }

    public static boolean hasPersistedWritePermission(Context ctx, Uri uri) {
        if (uri == null) return false;
        try {
            List<UriPermission> perms = ctx.getContentResolver().getPersistedUriPermissions();
            for (UriPermission p : perms) {
                if (uri.equals(p.getUri()) && p.isWritePermission()) {
                    return true;
                }
            }
        } catch (Exception ignored) {
        }
        return false;
    }

    public static void releasePersistablePermissionQuietly(Context ctx, Uri uri) {
        if (uri == null) return;
        try {
            int flags = Intent.FLAG_GRANT_READ_URI_PERMISSION | Intent.FLAG_GRANT_WRITE_URI_PERMISSION;
            ctx.getContentResolver().releasePersistableUriPermission(uri, flags);
        } catch (Exception ignored) {
        }
    }

    public static void clearBackupDirectory(Context ctx) {
        SharedPreferences prefs = ctx.getSharedPreferences(BACKUP_PREFS_NAME, Context.MODE_PRIVATE);
        String oldUriStr = prefs.getString(KEY_BACKUP_TREE_URI, null);
        if (!TextUtils.isEmpty(oldUriStr)) {
            try {
                releasePersistablePermissionQuietly(ctx, Uri.parse(oldUriStr));
            } catch (Exception ignored) {
            }
        }
        prefs.edit().clear().apply();
    }

    public static DirectoryInfo getSavedDirectory(Context ctx) {
        SharedPreferences prefs = ctx.getSharedPreferences(BACKUP_PREFS_NAME, Context.MODE_PRIVATE);
        String uriStr = prefs.getString(KEY_BACKUP_TREE_URI, null);
        String displayName = prefs.getString(KEY_BACKUP_DISPLAY_NAME, null);
        if (TextUtils.isEmpty(uriStr)) {
            return null;
        }
        Uri uri = Uri.parse(uriStr);
        if (hasPersistedWritePermission(ctx, uri)) {
            String label = TextUtils.isEmpty(displayName) ? resolveTreeDisplayName(ctx, uri) : displayName;
            return new DirectoryInfo(uriStr, label);
        }
        // 权限已被系统撤销，清理失效记录
        prefs.edit().clear().apply();
        return null;
    }

    public static DirectoryInfo persistTreeUri(Context ctx, Uri treeUri) throws SecurityException {
        int takeFlags = Intent.FLAG_GRANT_READ_URI_PERMISSION | Intent.FLAG_GRANT_WRITE_URI_PERMISSION;
        ctx.getContentResolver().takePersistableUriPermission(treeUri, takeFlags);

        SharedPreferences prefs = ctx.getSharedPreferences(BACKUP_PREFS_NAME, Context.MODE_PRIVATE);
        String oldUriStr = prefs.getString(KEY_BACKUP_TREE_URI, null);
        if (!TextUtils.isEmpty(oldUriStr) && !oldUriStr.equals(treeUri.toString())) {
            try {
                releasePersistablePermissionQuietly(ctx, Uri.parse(oldUriStr));
            } catch (Exception ignored) {
            }
        }

        String displayName = resolveTreeDisplayName(ctx, treeUri);
        prefs.edit()
                .putString(KEY_BACKUP_TREE_URI, treeUri.toString())
                .putString(KEY_BACKUP_DISPLAY_NAME, displayName)
                .apply();
        return new DirectoryInfo(treeUri.toString(), displayName);
    }

    public static SaveResult trySaveToSavedDirectory(
            Context ctx,
            String filename,
            String content,
            String mimeType
    ) {
        SharedPreferences prefs = ctx.getSharedPreferences(BACKUP_PREFS_NAME, Context.MODE_PRIVATE);
        String uriStr = prefs.getString(KEY_BACKUP_TREE_URI, null);
        String displayName = prefs.getString(KEY_BACKUP_DISPLAY_NAME, null);
        if (TextUtils.isEmpty(uriStr)) {
            return null;
        }
        Uri treeUri = Uri.parse(uriStr);
        if (!hasPersistedWritePermission(ctx, treeUri)) {
            prefs.edit().clear().apply();
            return null;
        }
        try {
            String treeDocId = DocumentsContract.getTreeDocumentId(treeUri);
            Uri parentDocUri = DocumentsContract.buildDocumentUriUsingTree(treeUri, treeDocId);
            Uri createdUri = DocumentsContract.createDocument(
                    ctx.getContentResolver(),
                    parentDocUri,
                    normalizeMimeType(mimeType),
                    filename
            );
            if (createdUri != null && writeUtf8ToUri(ctx.getContentResolver(), createdUri, content)) {
                String actualName = resolveSingleFileDisplayName(ctx, createdUri, filename);
                String locationLabel = TextUtils.isEmpty(displayName)
                        ? resolveTreeDisplayName(ctx, treeUri)
                        : displayName;
                return new SaveResult(createdUri.toString(), actualName, locationLabel);
            }
        } catch (Exception ignored) {
            // 目录被删除或写入受限，降级到系统“另存为”选择器
        }
        return null;
    }

    public static SaveResult writeSingleFile(
            Context ctx,
            Uri targetUri,
            String content,
            String fallbackName
    ) {
        if (!writeUtf8ToUri(ctx.getContentResolver(), targetUri, content)) {
            return null;
        }
        return new SaveResult(
                targetUri.toString(),
                resolveSingleFileDisplayName(ctx, targetUri, fallbackName),
                "所选位置"
        );
    }

    public static String resolveTreeDisplayName(Context ctx, Uri treeUri) {
        if (treeUri == null) return "";
        try {
            String docId = DocumentsContract.getTreeDocumentId(treeUri);
            Uri docUri = DocumentsContract.buildDocumentUriUsingTree(treeUri, docId);
            Cursor cursor = ctx.getContentResolver().query(
                    docUri,
                    new String[]{DocumentsContract.Document.COLUMN_DISPLAY_NAME},
                    null,
                    null,
                    null
            );
            if (cursor != null) {
                try {
                    if (cursor.moveToFirst() && !cursor.isNull(0)) {
                        String name = cursor.getString(0);
                        if (!TextUtils.isEmpty(name)) {
                            // 尝试保留上级路径信息（如 primary:Documents/Backup -> Documents/Backup）
                            if (!TextUtils.isEmpty(docId) && docId.contains(":")) {
                                String afterColon = docId.substring(docId.indexOf(':') + 1);
                                if (!TextUtils.isEmpty(afterColon)) {
                                    return afterColon;
                                }
                            }
                            return name;
                        }
                    }
                } finally {
                    cursor.close();
                }
            }
            if (!TextUtils.isEmpty(docId) && docId.contains(":")) {
                String afterColon = docId.substring(docId.indexOf(':') + 1);
                if (!TextUtils.isEmpty(afterColon)) return afterColon;
            }
        } catch (Exception ignored) {
        }
        return "已选文件夹";
    }

    public static String resolveSingleFileDisplayName(Context ctx, Uri fileUri, String fallback) {
        if (fileUri == null) return fallback;
        try {
            Cursor cursor = ctx.getContentResolver().query(
                    fileUri,
                    new String[]{OpenableColumns.DISPLAY_NAME},
                    null,
                    null,
                    null
            );
            if (cursor != null) {
                try {
                    if (cursor.moveToFirst() && !cursor.isNull(0)) {
                        String name = cursor.getString(0);
                        if (!TextUtils.isEmpty(name)) return name;
                    }
                } finally {
                    cursor.close();
                }
            }
        } catch (Exception ignored) {
        }
        return fallback;
    }

    public static boolean writeUtf8ToUri(ContentResolver resolver, Uri targetUri, String content) {
        if (targetUri == null) return false;
        try (OutputStream out = resolver.openOutputStream(targetUri, "wt")) {
            if (out == null) return false;
            out.write((content == null ? "" : content).getBytes(StandardCharsets.UTF_8));
            out.flush();
            return true;
        } catch (Exception e) {
            return false;
        }
    }
}
