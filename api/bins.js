// api/bin.js — résolution BIN : réseau, banque, pays, téléphone masqué cohérent
const CACHE = new Map();
const DIAL = {
  FR:'+33', BE:'+32', CH:'+41', LU:'+352', CA:'+1', US:'+1', GB:'+44',
  ES:'+34', IT:'+39', DE:'+49', PT:'+351', NL:'+31', IE:'+353', AT:'+43',
  MA:'+212', DZ:'+213', TN:'+216', SN:'+221', CI:'+225', CM:'+237'
};
const SCHEMES = [
  [/^4/,                 'visa',     'VISA',      '#1a1f71'],
  [/^(5[1-5]|2[2-7])/,   'mc',       'MASTERCARD', '#eb001b'],
  [/^3[47]/,             'amex',     'AMEX',      '#2e77bc'],
  [/^(6011|64[4-9]|65)/, 'discover', 'DISCOVER',  '#e55c20'],
  [/^35/,                'jcb',      'JCB',       '#0f4c81'],
  [/^62/,                'unionpay', 'UNIONPAY',  '#00447c']
];

function digits(s){ return String(s||'').replace(/\D/g,''); }
function schemeOf(n){
  for (const [re,code,label,color] of SCHEMES) if (re.test(n)) return {code,label,color};
  return {code:'cb', label:'CARTE', color:'#4b5563'};
}
function phoneFor(cc){
  const dial = DIAL[cc] || '+1';
  const a = String(Math.floor(10 + Math.random()*89));
  const b = String(Math.floor(10 + Math.random()*89));
  return dial + ' 6 •• •• ' + a + ' ' + b;
}

async function lookup(bin){
  if (CACHE.has(bin)) return CACHE.get(bin);
  let out = {};
  try {
    const r = await fetch('https://lookup.binlist.net/' + bin, {
      headers: { 'Accept-Version': '3' }, signal: AbortSignal.timeout(2500)
    });
    if (r.ok) {
      const j = await r.json();
      out = {
        scheme: j.scheme, bank: j.bank && j.bank.name,
        cc: j.country && j.country.alpha2, prepaid: j.type === 'prepaid',
        level: j.brand
      };
    }
  } catch {}
  if (!out.cc) {
    try {
      const r = await fetch('https://data.handyapi.com/bin/' + bin, { signal: AbortSignal.timeout(2500) });
      if (r.ok) {
        const j = await r.json();
        out = {
          scheme: j.Scheme, bank: j.Issuer,
          cc: j.Country && j.Country.A2, prepaid: /prepaid/i.test(j.CardType||''),
          level: j.CardLevel
        };
      }
    } catch {}
  }
  CACHE.set(bin, out);
  return out;
}

module.exports = async function handler(req, res){
  res.setHeader('Cache-Control', 'public, max-age=3600');
  const bin = digits(req.query.bin).slice(0, 8);
  if (bin.length < 6) return res.status(400).json({ ok: false });

  const s = schemeOf(bin);
  const info = await lookup(bin);
  const cc = String(info.cc || '').toUpperCase();

  return res.status(200).json({
    ok: true,
    scheme: s.code, label: (info.scheme || s.label).toUpperCase(), color: s.color,
    bank: info.bank || null, country: cc || null,
    phone: cc ? phoneFor(cc) : null,
    prepaid: !!info.prepaid, level: info.level || null
  });
};
