'use strict';

const crypto = require('node:crypto');

/**
 * Curated multilingual greeting registry supporting dynamic route resolution,
 * tone adaptation (standard, formal, poetic, geek), script direction, and timezone awareness.
 */
const LOCALES = {
  'zh-CN': {
    code: 'zh-CN',
    aliases: ['zh', 'cn', 'zh-hans'],
    language: '简体中文',
    englishName: 'Chinese (Simplified)',
    region: 'Asia/Shanghai',
    edgeNode: 'ap-east-sha1',
    dir: 'ltr',
    tones: {
      standard: { template: '你好，{name}！', phonetic: 'Nǐ hǎo, {name}!' },
      formal: { template: '{name}，您好！欢迎接入全球问候网关。', phonetic: '{name}, nín hǎo!' },
      poetic: { template: '山海自有归期，你好，{name}。', phonetic: 'Shānhǎi zì yǒu guīqī, nǐ hǎo, {name}.' },
      geek: { template: '0x48656C6C6F // 进程已就绪，你好 {name}！', phonetic: 'Process ready // Nǐ hǎo {name}!' }
    },
    defaultTarget: '世界',
    note: '汉语标准问候，支持礼貌敬语与意境变体。'
  },
  'en-US': {
    code: 'en-US',
    aliases: ['en', 'us', 'en-gb'],
    language: 'English',
    englishName: 'English (US)',
    region: 'America/New_York',
    edgeNode: 'us-east-iad1',
    dir: 'ltr',
    tones: {
      standard: { template: 'Hello, {name}!', phonetic: '/həˈloʊ/' },
      formal: { template: 'Greetings, {name}. System telemetry is nominal.', phonetic: '/ˈɡriːtɪŋz/' },
      poetic: { template: 'Across the quiet wire, hello to you, {name}.', phonetic: '/əˈkrɔːs ðə ˈkwaɪət ˈwaɪər/' },
      geek: { template: 'SYN -> SYN-ACK -> ACK: Hello, {name}!', phonetic: 'TCP 3-Way Handshake Complete' }
    },
    defaultTarget: 'World',
    note: 'Classic Kernighan & Ritchie 1978 lineage.'
  },
  'ja-JP': {
    code: 'ja-JP',
    aliases: ['ja', 'jp'],
    language: '日本語',
    englishName: 'Japanese',
    region: 'Asia/Tokyo',
    edgeNode: 'ap-northeast-hnd1',
    dir: 'ltr',
    tones: {
      standard: { template: 'こんにちは、{name}！', phonetic: 'Konnichiwa, {name}!' },
      formal: { template: 'ご機嫌よう、{name}様。接続が確立されました。', phonetic: 'Gokigen’yō, {name}-sama.' },
      poetic: { template: '風光る季節に、こんにちは、{name}。', phonetic: 'Kaze hikaru kisetsu ni, konnichiwa.' },
      geek: { template: '[STDOUT] こんにちは、{name} // 応答時間正常', phonetic: 'STDOUT: Konnichiwa, {name}' }
    },
    defaultTarget: '世界',
    note: '時間帯と礼節に応じた日本語の挨拶。'
  },
  'fr-FR': {
    code: 'fr-FR',
    aliases: ['fr'],
    language: 'Français',
    englishName: 'French',
    region: 'Europe/Paris',
    edgeNode: 'eu-west-cdg1',
    dir: 'ltr',
    tones: {
      standard: { template: 'Bonjour, {name} !', phonetic: '/bɔ̃.ʒuʁ/' },
      formal: { template: 'Bienvenue, {name}. Le service est opérationnel.', phonetic: '/bjɛ̃.və.ny/' },
      poetic: { template: 'Sous la lumière de l’aube, bonjour {name}.', phonetic: '/su la ly.mjɛʁ də lob/' },
      geek: { template: 'HTTP/2 200 OK — Bonjour, {name} !', phonetic: 'Status 200 Bonjour' }
    },
    defaultTarget: 'le Monde',
    note: 'Typographie française avec espace fine avant le point d’exclamation.'
  },
  'de-DE': {
    code: 'de-DE',
    aliases: ['de'],
    language: 'Deutsch',
    englishName: 'German',
    region: 'Europe/Berlin',
    edgeNode: 'eu-central-fra1',
    dir: 'ltr',
    tones: {
      standard: { template: 'Hallo, {name}!', phonetic: '/ˈhaloː/' },
      formal: { template: 'Guten Tag, {name}. Alle Systeme laufen stabil.', phonetic: '/ˈɡuːtn̩ taːk/' },
      poetic: { template: 'Zwischen Takt und Stille: Hallo, {name}.', phonetic: '/ˈtsvɪʃn̩ takt ʊnt ˈʃtɪlə/' },
      geek: { template: 'init(0) -> Hallo, {name}! Latenz im Zielbereich.', phonetic: 'Kernel init OK' }
    },
    defaultTarget: 'Welt',
    note: 'Präzise deutsche System- und Alltagsbegrüßung.'
  },
  'es-ES': {
    code: 'es-ES',
    aliases: ['es', 'es-mx'],
    language: 'Español',
    englishName: 'Spanish',
    region: 'Europe/Madrid',
    edgeNode: 'eu-south-mad1',
    dir: 'ltr',
    tones: {
      standard: { template: '¡Hola, {name}!', phonetic: '/ˈo.la/' },
      formal: { template: 'Saludos cordiales, {name}. Servicio activo.', phonetic: '/saˈlu.ðos/' },
      poetic: { template: 'Donde empieza el horizonte, ¡hola, {name}!', phonetic: '/ˈdon.de emˈpje.θa/' },
      geek: { template: 'ping -c 1 {name} -> ¡Hola! 0% packet loss', phonetic: 'ICMP Echo Reply' }
    },
    defaultTarget: 'Mundo',
    note: 'Incluye signos de exclamación de apertura y cierre.'
  },
  'ar-SA': {
    code: 'ar-SA',
    aliases: ['ar'],
    language: 'العربية',
    englishName: 'Arabic',
    region: 'Asia/Riyadh',
    edgeNode: 'me-central-ruh1',
    dir: 'rtl',
    tones: {
      standard: { template: 'مرحباً يا {name}!', phonetic: 'Marḥaban yā {name}!' },
      formal: { template: 'أهلاً وسهلاً بك يا {name}، النظام يعمل بكفاءة.', phonetic: 'Ahlan wa-sahlan bika yā {name}.' },
      poetic: { template: 'سلامٌ كضوء الفجر، مرحباً يا {name}.', phonetic: 'Salāmun ka-ḍawʾ al-fajr.' },
      geek: { template: 'UTF-8 [RTL] :: مرحباً يا {name}!', phonetic: 'BiDi RTL Render Ready' }
    },
    defaultTarget: 'عالم',
    note: 'Supports right-to-left (RTL) bidirectional script rendering.'
  },
  'ko-KR': {
    code: 'ko-KR',
    aliases: ['ko', 'kr'],
    language: '한국어',
    englishName: 'Korean',
    region: 'Asia/Seoul',
    edgeNode: 'ap-northeast-icn1',
    dir: 'ltr',
    tones: {
      standard: { template: '안녕하세요, {name}!', phonetic: 'Annyeonghaseyo, {name}!' },
      formal: { template: '{name}님, 환영합니다. 모든 노드가 정상입니다.', phonetic: '{name}-nim, hwanyeonghamnida.' },
      poetic: { template: '새벽 별빛을 담아, 안녕하세요 {name}.', phonetic: 'Saebyeok byeolbicheul dama.' },
      geek: { template: 'await greet("{name}") // 안녕하세요!', phonetic: 'Async Promise Resolved' }
    },
    defaultTarget: '세계',
    note: '현대 한국어 경어체 기반 인사말.'
  },
  'hi-IN': {
    code: 'hi-IN',
    aliases: ['hi', 'in'],
    language: 'हिन्दी',
    englishName: 'Hindi',
    region: 'Asia/Kolkata',
    edgeNode: 'ap-south-bom1',
    dir: 'ltr',
    tones: {
      standard: { template: 'नमस्ते, {name}!', phonetic: 'Namaste, {name}!' },
      formal: { template: 'प्रणाम {name}, प्रणाली पूर्णतः सक्रिय है।', phonetic: 'Praṇām {name}.' },
      poetic: { template: 'नई किरण के साथ, नमस्ते {name}।', phonetic: 'Naī kiraṇ ke sāth, namaste.' },
      geek: { template: 'λx.नमस्ते(x) |> "{name}"', phonetic: 'Lambda Reduction Complete' }
    },
    defaultTarget: 'दुनिया',
    note: 'Devanagari script greeting with cultural honorifics.'
  },
  'pt-BR': {
    code: 'pt-BR',
    aliases: ['pt'],
    language: 'Português',
    englishName: 'Portuguese (Brazil)',
    region: 'America/Sao_Paulo',
    edgeNode: 'sa-east-gru1',
    dir: 'ltr',
    tones: {
      standard: { template: 'Olá, {name}!', phonetic: '/oˈla/' },
      formal: { template: 'Saudações, {name}. Conexão estabelecida.', phonetic: '/saw.daˈsõj̃s/' },
      poetic: { template: 'Entre mares e sinais, olá, {name}.', phonetic: '/ˈẽ.tɾi ˈma.ɾis/' },
      geek: { template: 'curl -s /hello/pt-BR -> Olá, {name}!', phonetic: 'Edge POP sa-east-gru1' }
    },
    defaultTarget: 'Mundo',
    note: 'Saudação lusófona roteada pelo nó sul-americano.'
  }
};

// Build fast lookup index for canonical codes and short aliases
const ALIAS_INDEX = new Map();
for (const [code, entry] of Object.entries(LOCALES)) {
  ALIAS_INDEX.set(code.toLowerCase(), code);
  for (const alias of entry.aliases) {
    ALIAS_INDEX.set(alias.toLowerCase(), code);
  }
}

function resolveLocaleCode(rawLocale, acceptLanguageHeader = '') {
  if (rawLocale && rawLocale !== 'auto') {
    const cleaned = String(rawLocale).trim().toLowerCase();
    if (ALIAS_INDEX.has(cleaned)) {
      return { code: ALIAS_INDEX.get(cleaned), matchedBy: 'route_param', fallback: false };
    }
    const base = cleaned.split('-')[0];
    if (ALIAS_INDEX.has(base)) {
      return { code: ALIAS_INDEX.get(base), matchedBy: 'language_prefix', fallback: false };
    }
    return { code: null, matchedBy: 'none', fallback: false };
  }

  if (acceptLanguageHeader) {
    const parts = String(acceptLanguageHeader)
      .split(',')
      .map((item) => {
        const [tag, qPart] = item.trim().split(';q=');
        const q = qPart ? parseFloat(qPart) : 1.0;
        return { tag: tag.trim().toLowerCase(), q: Number.isNaN(q) ? 0 : q };
      })
      .sort((a, b) => b.q - a.q);

    for (const { tag } of parts) {
      if (ALIAS_INDEX.has(tag)) {
        return { code: ALIAS_INDEX.get(tag), matchedBy: 'accept_language', fallback: false };
      }
      const prefix = tag.split('-')[0];
      if (ALIAS_INDEX.has(prefix)) {
        return { code: ALIAS_INDEX.get(prefix), matchedBy: 'accept_language_prefix', fallback: false };
      }
    }
  }

  return { code: 'zh-CN', matchedBy: 'default', fallback: true };
}

function formatLocalTime(timeZone) {
  try {
    return new Intl.DateTimeFormat('en-GB', {
      timeZone,
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
      hour12: false
    }).format(new Date());
  } catch {
    return new Date().toISOString().slice(11, 19);
  }
}

function buildGreetingPayload({ rawLocale, acceptLanguage, name, tone = 'standard', requestId }) {
  const resolution = resolveLocaleCode(rawLocale, acceptLanguage);
  if (!resolution.code) {
    return {
      ok: false,
      status: 404,
      error: {
        code: 'LOCALE_NOT_SUPPORTED',
        message: `Unsupported locale '${rawLocale}'. Query GET /api/v1/locales for available routes.`,
        supportedLocales: Object.keys(LOCALES)
      }
    };
  }

  const entry = LOCALES[resolution.code];
  const selectedTone = Object.prototype.hasOwnProperty.call(entry.tones, tone) ? tone : 'standard';
  const targetName = name && String(name).trim() ? String(name).trim().slice(0, 64) : entry.defaultTarget;

  const message = entry.tones[selectedTone].template.replace(/\{name\}/g, targetName);
  const phonetic = entry.tones[selectedTone].phonetic.replace(/\{name\}/g, targetName);
  const reqId = requestId || `hw_${crypto.randomBytes(6).toString('hex')}`;

  return {
    ok: true,
    status: 200,
    data: {
      requestId: reqId,
      greeting: {
        message,
        phonetic,
        target: targetName,
        tone: selectedTone,
        direction: entry.dir,
        byteLength: Buffer.byteLength(message, 'utf8')
      },
      locale: {
        code: entry.code,
        language: entry.language,
        englishName: entry.englishName,
        note: entry.note,
        resolution: resolution.matchedBy
      },
      routing: {
        edgeNode: entry.edgeNode,
        timeZone: entry.region,
        localTime: formatLocalTime(entry.region),
        timestamp: new Date().toISOString()
      }
    }
  };
}

function listLocales() {
  return Object.values(LOCALES).map((item) => ({
    code: item.code,
    aliases: item.aliases,
    language: item.language,
    englishName: item.englishName,
    region: item.region,
    edgeNode: item.edgeNode,
    direction: item.dir,
    defaultTarget: item.defaultTarget,
    tones: Object.keys(item.tones),
    sample: item.tones.standard.template.replace(/\{name\}/g, item.defaultTarget)
  }));
}

module.exports = {
  LOCALES,
  resolveLocaleCode,
  buildGreetingPayload,
  listLocales
};
