// 天气接入服务：默认使用免 API Key 的 Open-Meteo，预留和风天气 (QWeather) 切换

const WMO_WEATHER_MAP = {
  0: '晴',
  1: '大部晴朗',
  2: '多云',
  3: '阴',
  45: '雾',
  48: '冻雾',
  51: '毛毛雨',
  53: '小雨',
  55: '细雨',
  56: '冻毛毛雨',
  57: '强冻毛毛雨',
  61: '小雨',
  63: '中雨',
  65: '大雨',
  66: '冻雨',
  67: '强冻雨',
  71: '小雪',
  73: '中雪',
  75: '大雪',
  77: '米雪',
  80: '阵雨',
  81: '中阵雨',
  82: '强阵雨',
  85: '小阵雪',
  86: '大阵雪',
  95: '雷阵雨',
  96: '雷雨伴冰雹',
  99: '强雷雨伴冰雹',
};

export function describeWmoCode(code) {
  return WMO_WEATHER_MAP[code] || '未知';
}

export function isWeatherCacheFresh(cached, city, provider, maxAgeMs = 30 * 60 * 1000) {
  if (!cached || !cached.fetchedAt) return false;
  if (provider && cached.provider && cached.provider !== provider) return false;
  if (city && cached.queryCity && cached.queryCity.trim() !== city.trim()) return false;
  return Date.now() - cached.fetchedAt < maxAgeMs;
}

function buildTempDiffText(todayMax, tomorrowMax, currentTemp) {
  if (typeof tomorrowMax !== 'number') return '';
  const ref = typeof todayMax === 'number' ? todayMax : currentTemp;
  if (typeof ref !== 'number') return '';
  const diff = Math.round(tomorrowMax - ref);
  if (Math.abs(diff) < 1) return '与今日相近';
  if (diff > 0) return `较今日升温约 ${diff}℃`;
  return `较今日降温约 ${Math.abs(diff)}℃`;
}

async function fetchWithTimeout(url, timeoutMs = 5500) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, { signal: controller.signal });
  } catch (err) {
    if (err?.name === 'AbortError') {
      throw new Error('天气接口请求超时，请稍后重试', { cause: err });
    }
    throw err;
  } finally {
    clearTimeout(timer);
  }
}

async function fetchOpenMeteo(city, timeoutMs = 5500) {
  const geoUrl = `https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(
    city.trim()
  )}&count=1&language=zh&format=json`;

  const geoRes = await fetchWithTimeout(geoUrl, timeoutMs);
  if (!geoRes.ok) {
    throw new Error(`地理编码请求失败 (${geoRes.status})`);
  }
  const geoData = await geoRes.json();
  const hit = geoData?.results?.[0];
  if (!hit) {
    throw new Error(`未找到城市「${city}」，请尝试更常见的城市名（如 上海、北京 或 Shanghai）`);
  }

  const forecastUrl = `https://api.open-meteo.com/v1/forecast?latitude=${hit.latitude}&longitude=${hit.longitude}&current=temperature_2m,weather_code&daily=weather_code,temperature_2m_max,temperature_2m_min,precipitation_probability_max&timezone=auto&forecast_days=2`;
  const fcRes = await fetchWithTimeout(forecastUrl, timeoutMs);
  if (!fcRes.ok) {
    throw new Error(`天气请求失败 (${fcRes.status})`);
  }
  const fc = await fcRes.json();

  const currentTemp = Math.round(fc?.current?.temperature_2m ?? 0);
  const weatherCode = fc?.current?.weather_code ?? 0;
  const weatherText = describeWmoCode(weatherCode);

  const todayMax = Math.round(fc?.daily?.temperature_2m_max?.[0] ?? currentTemp);
  const todayMin = Math.round(fc?.daily?.temperature_2m_min?.[0] ?? currentTemp);
  const tomorrowMax = Math.round(fc?.daily?.temperature_2m_max?.[1] ?? currentTemp);
  const tomorrowMin = Math.round(fc?.daily?.temperature_2m_min?.[1] ?? currentTemp);
  const tomorrowCode = fc?.daily?.weather_code?.[1] ?? weatherCode;
  const tomorrowText = describeWmoCode(tomorrowCode);
  const tomorrowPrecipProb = Number(fc?.daily?.precipitation_probability_max?.[1] ?? 0);
  const tempDiff = tomorrowMax - todayMax;
  const tempDiffText = buildTempDiffText(todayMax, tomorrowMax, currentTemp);

  return {
    provider: 'open-meteo',
    queryCity: city.trim(),
    cityName: hit.name || city.trim(),
    admin: hit.admin1 || '',
    currentTemp,
    weatherCode,
    weatherText,
    todayMax,
    todayMin,
    tomorrowMax,
    tomorrowMin,
    tomorrowText,
    tomorrowPrecipProb,
    tempDiff,
    tempDiffText,
    fetchedAt: Date.now(),
  };
}

async function fetchQWeather(city, apiKey, customHost, timeoutMs = 5500) {
  const key = String(apiKey || '').trim();
  if (!key) {
    throw new Error('请先填写和风天气 API Key，或切换回免 Key 的 Open-Meteo。');
  }
  const host = String(customHost || 'https://devapi.qweather.com')
    .trim()
    .replace(/\/+$/, '');
  const geoHost = host.includes('qweatherapi.com') ? host : 'https://geoapi.qweather.com';

  const geoRes = await fetchWithTimeout(
    `${geoHost}/v2/city/lookup?location=${encodeURIComponent(city.trim())}&key=${encodeURIComponent(key)}`,
    timeoutMs
  );
  if (!geoRes.ok) {
    throw new Error(`和风地理编码请求失败 (${geoRes.status})`);
  }
  const geoData = await geoRes.json();
  if (geoData.code !== '200' || !geoData.location?.length) {
    throw new Error(`和风城市查询失败 (code: ${geoData.code || '未知'})`);
  }
  const loc = geoData.location[0];

  const [nowRes, dailyRes] = await Promise.all([
    fetchWithTimeout(`${host}/v7/weather/now?location=${loc.id}&key=${encodeURIComponent(key)}`, timeoutMs),
    fetchWithTimeout(`${host}/v7/weather/3d?location=${loc.id}&key=${encodeURIComponent(key)}`, timeoutMs),
  ]);

  if (!nowRes.ok || !dailyRes.ok) {
    throw new Error('和风天气接口请求失败，请检查 Key 与 API Host。');
  }
  const nowData = await nowRes.json();
  const dailyData = await dailyRes.json();

  if (nowData.code !== '200' || dailyData.code !== '200') {
    throw new Error(`和风返回错误 (now: ${nowData.code}, 3d: ${dailyData.code})`);
  }

  const currentTemp = Number(nowData.now?.temp ?? 0);
  const weatherText = nowData.now?.text || '晴';
  const d0 = dailyData.daily?.[0] || {};
  const d1 = dailyData.daily?.[1] || d0;

  const todayMax = Number(d0.tempMax ?? currentTemp);
  const todayMin = Number(d0.tempMin ?? currentTemp);
  const tomorrowMax = Number(d1.tempMax ?? currentTemp);
  const tomorrowMin = Number(d1.tempMin ?? currentTemp);
  const tomorrowText = d1.textDay || weatherText;
  const tomorrowPrecipProb = Number(d1.precip ?? 0) > 0 ? Math.min(95, Math.round(Number(d1.precip) * 15 + 35)) : (tomorrowText.includes('雨') ? 65 : 10);
  const tempDiff = tomorrowMax - todayMax;

  return {
    provider: 'qweather',
    queryCity: city.trim(),
    cityName: loc.name || city.trim(),
    admin: loc.adm1 || '',
    currentTemp,
    weatherCode: Number(nowData.now?.icon ?? 0),
    weatherText,
    todayMax,
    todayMin,
    tomorrowMax,
    tomorrowMin,
    tomorrowText,
    tomorrowPrecipProb,
    tempDiff,
    tempDiffText: buildTempDiffText(todayMax, tomorrowMax, currentTemp),
    fetchedAt: Date.now(),
  };
}

export async function fetchWeather(weatherConfig, { timeoutMs = 5500 } = {}) {
  const city = String(weatherConfig?.city || '').trim();
  if (!city) {
    throw new Error('请先输入城市名称。');
  }
  if (weatherConfig.provider === 'qweather') {
    return fetchQWeather(city, weatherConfig.qweatherApiKey, weatherConfig.qweatherHost, timeoutMs);
  }
  return fetchOpenMeteo(city, timeoutMs);
}

export function formatWeatherForPrompt(weather) {
  if (!weather) return '';
  const rainTip =
    weather.tomorrowPrecipProb >= 50
      ? `明日降雨概率较高（约 ${weather.tomorrowPrecipProb}%），建议出门携带雨具`
      : weather.tomorrowPrecipProb >= 25
        ? `明日有局部降水可能（约 ${weather.tomorrowPrecipProb}%）`
        : `明日降雨概率较低（约 ${weather.tomorrowPrecipProb}%）`;

  return [
    `- 城市：${weather.cityName}${weather.admin ? `（${weather.admin}）` : ''}`,
    `- 当前天气：${weather.weatherText}，${weather.currentTemp}℃`,
    `- 明日预报：${weather.tomorrowText}，${weather.tomorrowMin}℃ ~ ${weather.tomorrowMax}℃（${weather.tempDiffText || '温度平稳'}）`,
    `- 降雨提示：${rainTip}`,
  ].join('\n');
}
