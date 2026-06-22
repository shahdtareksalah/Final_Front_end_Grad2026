// Maps spoken letter homophones → actual character (for local part)
const HOMOPHONE_MAP: Record<string, string> = {
  see: 'c', sea: 'c', bee: 'b', dee: 'd', gee: 'g', jay: 'j',
  kay: 'k', pee: 'p', cue: 'q', are: 'r', ess: 's', tee: 't',
  you: 'u', vee: 'v', ex: 'x', why: 'y', zee: 'z', zed: 'z',
};

const KNOWN_DOMAINS = [
  'gmail', 'googlemail', 'outlook', 'hotmail', 'yahoo', 'ymail',
  'apple', 'icloud', 'me', 'protonmail', 'proton', 'aol', 'live',
  'msn', 'mail', 'email', 'zoho', 'yandex', 'fastmail',
];

function replaceAtSign(s: string): string {
  return s
    .replace(/\s*at the rate\s*/g, '@')
    .replace(/\s*at sign\s*/g, '@')
    .replace(/\s*@\s*/g, '@')
    .replace(/\s*\[at\]\s*/g, '@')
    .replace(/\s*\(at\)\s*/g, '@')
    .replace(/\s+at\s+/g, '@')
    .replace(/\s+ad\s+/g, '@')            // "ad" → @ (pronunciation variant)
    .replace(/^at\s+/i, '@')
    .replace(/^ad\s+/i, '@')
    .replace(/\s+at$/i, '@')
    .replace(/\s+ad$/i, '@');
}

function replaceDots(s: string): string {
  return s
    .replace(/\s*\.\s*/g, '.')            // "." with spaces
    .replace(/\s+dot\s+/g, '.')           // " dot " with spaces
    .replace(/^dot\s+/i, '.')
    .replace(/\s+dot$/i, '.')
    .replace(/\s+period\s+/g, '.')
    // Handle run-together "somethingdotcom" → "something.com"
    .replace(/dot(?=[a-z])/g, '.')
    .replace(/period(?=[a-z])/g, '.');
}

function cleanLocalPart(s: string): string {
  // Replace homophones (see→c, etc.) — only standalone words
  let result = s;
  for (const [word, letter] of Object.entries(HOMOPHONE_MAP)) {
    result = result.replace(new RegExp(`\\b${word}\\b`, 'gi'), letter);
  }
  return result;
}

function removeSpaces(s: string): string {
  return s.replace(/\s+/g, '');
}

function applyDomainFix(domain: string): string {
  let d = domain.toLowerCase().trim();
  // If domain is a known name without TLD, append ".com"
  if (KNOWN_DOMAINS.includes(d) && !d.includes('.')) {
    return d + '.com';
  }
  // If domain looks like "gmailcom" (run together), split it
  for (const dom of KNOWN_DOMAINS) {
    if (d.startsWith(dom) && d.length > dom.length && !d.includes('.')) {
      const rest = d.slice(dom.length);
      if (/^[a-z]+$/.test(rest)) {
        return dom + '.' + rest;
      }
    }
  }
  return d;
}

export function normalizeEmail(text: string): string {
  let raw = text.trim();
  if (!raw) return text;

  // If already has @ with no spaces, just strip spaces and return
  if (raw.includes('@') && !/\s/.test(raw)) {
    return raw;
  }

  let processed = raw.toLowerCase();

  // Step 1: Replace @-like phrases
  processed = replaceAtSign(processed);

  // Step 2: If we now have @, split and process each part
  if (processed.includes('@')) {
    const parts = processed.split('@');
    let local = parts[0]?.trim() ?? '';
    let domain = parts.slice(1).join('@').trim();

    local = replaceDots(local);
    local = cleanLocalPart(local);
    domain = replaceDots(domain);
    domain = applyDomainFix(domain);

    return removeSpaces(local) + '@' + removeSpaces(domain);
  }

  // Step 3: No @ found yet — maybe it's all run together like "exampleatgmaildotcom"
  // Try inserting @ before a known domain
  for (const dom of KNOWN_DOMAINS) {
    const idx = processed.indexOf(dom);
    if (idx > 0) {
      // Found a domain name inside the text
      let local = processed.slice(0, idx);
      let domain = processed.slice(idx);

      // Clean up "at" that might be run together right before domain
      if (local.endsWith('at')) {
        local = local.slice(0, -2);
      }

      local = cleanLocalPart(local);
      local = replaceDots(local);
      local = removeSpaces(local);

      domain = replaceDots(domain);
      domain = applyDomainFix(domain);

      let email = local + '@' + removeSpaces(domain);
      return email;
    }
  }

  // Step 4: Still no luck — just do basic replacements and remove spaces
  processed = replaceAtSign(processed);
  processed = replaceDots(processed);
  processed = cleanLocalPart(processed);
  processed = removeSpaces(processed);

  // If it looks somewhat like an email (has @), return it
  if (processed.includes('@')) return processed;

  // Otherwise return the original — user can edit manually
  return text;
}
