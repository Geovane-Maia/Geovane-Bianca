/* ============================================================
   Países do mapa das memórias
   Código ISO, nome em português, continente e centro aproximado.
   As bandeirinhas são geradas a partir do código (sem imagens).
   ============================================================ */

const GROUPS = [
  ["América do Sul", [
    ["BR", "Brasil", -14.24, -51.93],
    ["AR", "Argentina", -38.42, -63.62],
    ["CL", "Chile", -35.68, -71.54],
    ["PE", "Peru", -9.19, -75.02],
    ["CO", "Colômbia", 4.57, -74.3],
    ["EC", "Equador", -1.83, -78.18],
    ["BO", "Bolívia", -16.29, -63.59],
    ["PY", "Paraguai", -23.44, -58.44],
    ["UY", "Uruguai", -32.52, -55.77],
    ["VE", "Venezuela", 6.42, -66.59],
    ["GY", "Guiana", 4.86, -58.93],
    ["SR", "Suriname", 3.92, -56.03],
  ]],
  ["América Central e Caribe", [
    ["MX", "México", 23.63, -102.55],
    ["GT", "Guatemala", 15.78, -90.23],
    ["BZ", "Belize", 17.19, -88.5],
    ["SV", "El Salvador", 13.79, -88.9],
    ["HN", "Honduras", 15.2, -86.24],
    ["NI", "Nicarágua", 12.87, -85.21],
    ["CR", "Costa Rica", 9.75, -83.75],
    ["PA", "Panamá", 8.54, -80.78],
    ["CU", "Cuba", 21.52, -77.78],
    ["DO", "República Dominicana", 18.74, -70.16],
    ["HT", "Haiti", 18.97, -72.29],
    ["JM", "Jamaica", 18.11, -77.3],
    ["PR", "Porto Rico", 18.22, -66.59],
    ["BS", "Bahamas", 25.03, -77.4],
    ["TT", "Trinidad e Tobago", 10.69, -61.22],
    ["BB", "Barbados", 13.19, -59.54],
  ]],
  ["América do Norte", [
    ["US", "Estados Unidos", 39.83, -98.58],
    ["CA", "Canadá", 56.13, -106.35],
  ]],
  ["Europa", [
    ["PT", "Portugal", 39.4, -8.22],
    ["ES", "Espanha", 40.46, -3.75],
    ["FR", "França", 46.23, 2.21],
    ["IT", "Itália", 41.87, 12.57],
    ["DE", "Alemanha", 51.17, 10.45],
    ["GB", "Reino Unido", 55.38, -3.44],
    ["IE", "Irlanda", 53.14, -7.69],
    ["NL", "Holanda", 52.13, 5.29],
    ["BE", "Bélgica", 50.5, 4.47],
    ["CH", "Suíça", 46.82, 8.23],
    ["AT", "Áustria", 47.52, 14.55],
    ["CZ", "República Tcheca", 49.82, 15.47],
    ["PL", "Polônia", 51.92, 19.15],
    ["HU", "Hungria", 47.16, 19.5],
    ["GR", "Grécia", 39.07, 21.82],
    ["HR", "Croácia", 45.1, 15.2],
    ["SI", "Eslovênia", 46.15, 14.99],
    ["SK", "Eslováquia", 48.67, 19.7],
    ["RO", "Romênia", 45.94, 24.97],
    ["BG", "Bulgária", 42.73, 25.49],
    ["RS", "Sérvia", 44.02, 21.01],
    ["BA", "Bósnia e Herzegovina", 43.92, 17.68],
    ["ME", "Montenegro", 42.71, 19.37],
    ["MK", "Macedônia do Norte", 41.61, 21.75],
    ["AL", "Albânia", 41.15, 20.17],
    ["EE", "Estônia", 58.6, 25.01],
    ["LV", "Letônia", 56.88, 24.6],
    ["LT", "Lituânia", 55.17, 23.88],
    ["FI", "Finlândia", 61.92, 25.75],
    ["SE", "Suécia", 60.13, 18.64],
    ["NO", "Noruega", 60.47, 8.47],
    ["DK", "Dinamarca", 56.26, 9.5],
    ["IS", "Islândia", 64.96, -19.02],
    ["UA", "Ucrânia", 48.38, 31.17],
    ["TR", "Turquia", 38.96, 35.24],
    ["RU", "Rússia", 61.52, 105.32],
    ["MT", "Malta", 35.94, 14.38],
    ["CY", "Chipre", 35.13, 33.43],
    ["LU", "Luxemburgo", 49.82, 6.13],
    ["MC", "Mônaco", 43.75, 7.41],
  ]],
  ["Ásia", [
    ["JP", "Japão", 36.2, 138.25],
    ["KR", "Coreia do Sul", 35.91, 127.77],
    ["CN", "China", 35.86, 104.2],
    ["TH", "Tailândia", 15.87, 100.99],
    ["VN", "Vietnã", 14.06, 108.28],
    ["ID", "Indonésia", -0.79, 113.92],
    ["MY", "Malásia", 4.21, 101.98],
    ["SG", "Singapura", 1.35, 103.82],
    ["PH", "Filipinas", 12.88, 121.77],
    ["IN", "Índia", 20.59, 78.96],
    ["NP", "Nepal", 28.39, 84.12],
    ["LK", "Sri Lanka", 7.87, 80.77],
    ["MV", "Maldivas", 3.2, 73.22],
    ["AE", "Emirados Árabes Unidos", 23.42, 53.85],
    ["QA", "Catar", 25.35, 51.18],
    ["SA", "Arábia Saudita", 23.89, 45.08],
    ["IL", "Israel", 31.05, 34.85],
    ["JO", "Jordânia", 30.59, 36.24],
    ["LB", "Líbano", 33.85, 35.86],
    ["KH", "Camboja", 12.57, 104.99],
    ["LA", "Laos", 19.86, 102.5],
    ["MM", "Mianmar", 21.91, 95.96],
    ["TW", "Taiwan", 23.7, 120.96],
    ["GE", "Geórgia", 42.32, 43.36],
    ["AM", "Armênia", 40.07, 45.04],
    ["AZ", "Azerbaijão", 40.14, 47.58],
    ["KZ", "Cazaquistão", 48.02, 66.92],
    ["UZ", "Uzbequistão", 41.38, 64.59],
  ]],
  ["África", [
    ["ZA", "África do Sul", -30.56, 22.94],
    ["EG", "Egito", 26.82, 30.8],
    ["MA", "Marrocos", 31.79, -7.09],
    ["TN", "Tunísia", 33.89, 9.54],
    ["DZ", "Argélia", 28.03, 1.66],
    ["KE", "Quênia", -0.02, 37.91],
    ["TZ", "Tanzânia", -6.37, 34.89],
    ["MU", "Maurício", -20.35, 57.55],
    ["SC", "Seychelles", -4.68, 55.49],
    ["NA", "Namíbia", -22.96, 18.49],
    ["BW", "Botsuana", -22.33, 24.68],
    ["ZW", "Zimbábue", -19.02, 29.15],
    ["MZ", "Moçambique", -18.67, 35.53],
    ["AO", "Angola", -11.2, 17.87],
    ["CV", "Cabo Verde", 16.54, -23.04],
    ["SN", "Senegal", 14.5, -14.45],
    ["GH", "Gana", 7.95, -1.02],
    ["NG", "Nigéria", 9.08, 8.68],
    ["ET", "Etiópia", 9.15, 40.49],
    ["RW", "Ruanda", -1.94, 29.87],
    ["UG", "Uganda", 1.37, 32.29],
    ["MG", "Madagascar", -18.77, 46.87],
  ]],
  ["Oceania", [
    ["AU", "Austrália", -25.27, 133.78],
    ["NZ", "Nova Zelândia", -40.9, 174.89],
    ["FJ", "Fiji", -17.71, 178.07],
    ["PF", "Polinésia Francesa", -17.68, -149.41],
    ["WS", "Samoa", -13.76, -172.1],
    ["TO", "Tonga", -21.18, -175.2],
  ]],
];

export const COUNTRIES = GROUPS.flatMap(([continent, rows]) =>
  rows.map(([code, name, lat, lng]) => ({ code, name, continent, lat, lng }))
);

const BY_CODE = new Map(COUNTRIES.map((c) => [c.code, c]));

export function countryByCode(code) {
  return BY_CODE.get(String(code || "").toUpperCase()) || null;
}

/** 🇧🇷 a partir de "BR" (navegadores sem bandeiras mostram as letras). */
export function flagEmoji(code = "") {
  const cc = String(code).toUpperCase();
  if (!/^[A-Z]{2}$/.test(cc)) return "🌍";
  return String.fromCodePoint(...[...cc].map((ch) => 0x1f1e6 + ch.charCodeAt(0) - 65));
}

export function countryLabel(code) {
  const c = countryByCode(code);
  if (!c) return "🌍 Outro lugar";
  return `${flagEmoji(c.code)} ${c.name}`;
}

/** País mais próximo de um ponto — usado para sugerir no painel. */
export function nearestCountry(lat, lng) {
  let best = null;
  let bestD = Infinity;
  for (const c of COUNTRIES) {
    const d = haversine(lat, lng, c.lat, c.lng);
    if (d < bestD) {
      bestD = d;
      best = c;
    }
  }
  return best ? { country: best, distanceKm: Math.round(bestD) } : null;
}

function haversine(lat1, lng1, lat2, lng2) {
  const rad = Math.PI / 180;
  const dLat = (lat2 - lat1) * rad;
  const dLng = (lng2 - lng1) * rad;
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(lat1 * rad) * Math.cos(lat2 * rad) * Math.sin(dLng / 2) ** 2;
  return 6371 * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}
