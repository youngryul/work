/** Capacitor 앱 화면의 origin (안드로이드 / iOS) */
const APP_ORIGINS = new Set(['https://localhost', 'capacitor://localhost'])

/**
 * 모바일 앱에서 온 요청만 다른 출처 호출을 허용한다. (웹은 같은 출처라 필요 없음)
 * @param {import('http').IncomingMessage} req
 * @param {import('http').ServerResponse} res
 */
export function applyAppCors(req, res) {
  res.setHeader('Vary', 'Origin')
  const origin = req.headers.origin
  if (!origin || !APP_ORIGINS.has(origin)) return
  res.setHeader('Access-Control-Allow-Origin', origin)
  res.setHeader('Access-Control-Allow-Methods', 'GET, OPTIONS')
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Accept')
}
