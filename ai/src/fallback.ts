import { SchemeMatch } from '@scholarpath/engine';

export type ExplanationLanguage = 'en' | 'kn' | 'hi';

interface FallbackTemplates {
  eligible: (m: SchemeMatch) => string;
  nearlyEligible: (m: SchemeMatch, missingLabels: string) => string;
  needsVerification: (m: SchemeMatch) => string;
  notMatched: (m: SchemeMatch) => string;
}

const FALLBACK_TEMPLATES: Record<ExplanationLanguage, FallbackTemplates> = {
  en: {
    eligible: (m) =>
      `Based on our verified rule engine, your profile satisfies all criteria for ${m.schemeTitle}. Annual benefit: Rs ${m.financialBenefit}. Deadline: ${m.deadline}. Final eligibility is determined by the official authority.`,
    nearlyEligible: (m, missingLabels) =>
      `You are Nearly Eligible for ${m.schemeTitle}. To become eligible, you need to satisfy: ${missingLabels}. Deadline: ${m.deadline}.`,
    needsVerification: (m) =>
      `Your application status for ${m.schemeTitle} requires data verification for missing fields. Please update your profile details.`,
    notMatched: (m) =>
      `Your profile does not currently match the published criteria for ${m.schemeTitle}. Refer to official guidelines at ${m.officialUrl} for details.`
  },
  hi: {
    eligible: (m) =>
      `हमारे सत्यापित नियम इंजन के अनुसार, आपकी प्रोफ़ाइल ${m.schemeTitle} की सभी शर्तों को पूरा करती है। वार्षिक लाभ: Rs ${m.financialBenefit}। अंतिम तिथि: ${m.deadline}। अंतिम पात्रता आधिकारिक प्राधिकरण द्वारा तय की जाती है।`,
    nearlyEligible: (m, missingLabels) =>
      `आप ${m.schemeTitle} के लिए लगभग पात्र (Nearly Eligible) हैं। पात्र बनने के लिए आपको इन्हें पूरा करना होगा: ${missingLabels}। अंतिम तिथि: ${m.deadline}।`,
    needsVerification: (m) =>
      `${m.schemeTitle} के लिए आपकी स्थिति हेतु अधूरे विवरण का सत्यापन आवश्यक है। कृपया अपनी प्रोफ़ाइल जानकारी अपडेट करें।`,
    notMatched: (m) =>
      `आपकी प्रोफ़ाइल वर्तमान में ${m.schemeTitle} के प्रकाशित मानदंडों से मेल नहीं खाती। अधिक जानकारी के लिए ${m.officialUrl} देखें।`
  },
  kn: {
    eligible: (m) =>
      `ನಮ್ಮ ಪರಿಶೀಲಿಸಿದ ನಿಯಮ ಎಂಜಿನ್ ಪ್ರಕಾರ, ನಿಮ್ಮ ಪ್ರೊಫೈಲ್ ${m.schemeTitle} ಯೋಜನೆಯ ಎಲ್ಲಾ ಅರ್ಹತಾ ಮಾನದಂಡಗಳನ್ನು ಪೂರೈಸುತ್ತದೆ. ವಾರ್ಷಿಕ ಸೌಲಭ್ಯ: Rs ${m.financialBenefit}. ಕೊನೆಯ ದಿನಾಂಕ: ${m.deadline}. ಅಂತಿಮ ಅರ್ಹತೆಯನ್ನು ಅಧಿಕೃತ ಪ್ರಾಧಿಕಾರವು ನಿರ್ಧರಿಸುತ್ತದೆ.`,
    nearlyEligible: (m, missingLabels) =>
      `ನೀವು ${m.schemeTitle} ಯೋಜನೆಗೆ ಬಹುತೇಕ ಅರ್ಹರಾಗಿದ್ದೀರಿ (Nearly Eligible). ಅರ್ಹತೆ ಪಡೆಯಲು ಇವುಗಳನ್ನು ಪೂರೈಸಬೇಕು: ${missingLabels}. ಕೊನೆಯ ದಿನಾಂಕ: ${m.deadline}.`,
    needsVerification: (m) =>
      `${m.schemeTitle} ಅರ್ಜಿ ಸ್ಥಿತಿಗಾಗಿ ಬಾಕಿ ಇರುವ ವಿವರಗಳ ಪರಿಶೀಲನೆ ಅಗತ್ಯವಿದೆ. ದಯವಿಟ್ಟು ನಿಮ್ಮ ಪ್ರೊಫೈಲ್ ವಿವರಗಳನ್ನು ನವೀಕರಿಸಿ.`,
    notMatched: (m) =>
      `ನಿಮ್ಮ ಪ್ರೊಫೈಲ್ ಪ್ರಸ್ತುತ ${m.schemeTitle} ಯೋಜನೆಯ ಪ್ರಕಟಿತ ಮಾನದಂಡಗಳಿಗೆ ಹೊಂದಿಕೆಯಾಗುವುದಿಲ್ಲ. ಹೆಚ್ಚಿನ ವಿವರಗಳಿಗಾಗಿ ${m.officialUrl} ನೋಡಿ.`
  }
};

/**
 * Generates a deterministic, grounded fallback explanation in the requested language
 * when Gemini AI is unavailable, unconfigured, or rejected by the answer guard.
 */
export function getDeterministicFallback(
  match: SchemeMatch,
  language: ExplanationLanguage = 'en'
): string {
  const templates = FALLBACK_TEMPLATES[language] ?? FALLBACK_TEMPLATES.en;

  if (match.state === 'ELIGIBLE') {
    return templates.eligible(match);
  }

  if (match.state === 'NEARLY_ELIGIBLE') {
    const missingLabels =
      match.missingActionableRules.map((m) => m.ruleLabel).join('; ') ||
      'pending required documents';
    return templates.nearlyEligible(match, missingLabels);
  }

  if (match.state === 'NEEDS_VERIFICATION') {
    return templates.needsVerification(match);
  }

  return templates.notMatched(match);
}
