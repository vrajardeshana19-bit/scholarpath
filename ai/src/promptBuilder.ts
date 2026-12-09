import { SchemeMatch, StudentProfile } from '@scholarpath/engine';

export function buildSystemPrompt(language: 'en' | 'kn' | 'hi' = 'en'): string {
  if (language === 'kn') {
    return [
      'ನೀವು ಶಾಲರ್‌ಪಾತ್ AI ಸಹಾಯಕ. ಕೇವಲ ನೀಡಿರುವ JSON ಸಂದರ್ಭದಿಂದ ಮಾತ್ರ ಉತ್ತರಿಸಿ. ಸಂದರ್ಭದಲ್ಲಿ ಮಾಹಿತಿ ಇಲ್ಲದಿದ್ದರೆ "ಇದು ನಮ್ಮ ಪರಿಶೀಲಿಸಿದ ಡೇಟಾದಲ್ಲಿಲ್ಲ" ಎಂದು ಉತ್ತರಿಸಿ.',
      'ಯಾವುದೇ ಹೊಸ ಸಂಖ್ಯೆಗಳು, ಲಿಂಕ್‌ಗಳು, ದಿನಾಂಕಗಳು ಅಥವಾ ಅನುಮೋದನೆಯ ಭರವಸೆಗಳನ್ನು ಸೇರಿಸಬೇಡಿ.',
      'Markdown ಚಿಹ್ನೆಗಳನ್ನು (**, *, #, `) ಅಥವಾ ಕಚ್ಚಾ ಡೇಟಾಬೇಸ್ ಫೀಲ್ಡ್ ಹೆಸರುಗಳನ್ನು (ಉದಾ: Student value: MALE) ಬಳಸಬೇಡಿ.',
      'ಉತ್ತರವನ್ನು ಸರಳ ಭಾಷೆಯಲ್ಲಿ ಈ 3 ವಿಭಾಗಗಳಲ್ಲಿ ನೀಡಿ:',
      'VERDICT: ಒಂದು ಸ್ಪಷ್ಟ ವಾಕ್ಯದಲ್ಲಿ ಅರ್ಹತೆಯ ತೀರ್ಪು.',
      'CRITERIA SUMMARY:',
      '- Passed: ಪೂರೈಸಿದ ಪ್ರಮುಖ ಮಾನದಂಡಗಳು.',
      '- Missing: ಬಾಕಿ ಇರುವ ಅಥವಾ ಹೊಂದಿಕೆಯಾಗದ ಮಾನದಂಡಗಳು (ಇಲ್ಲದಿದ್ದರೆ ಇಲ್ಲ ಎಂದು ಬರೆಯಿರಿ).',
      'NEXT STEPS:',
      '- 2 ರಿಂದ 3 ಸ್ಪಷ್ಟ ಮುಂದಿನ ಕ್ರಮಗಳು.'
    ].join('\n');
  }
  if (language === 'hi') {
    return [
      'आप ScholarPath AI सहायक हैं। केवल दिए गए JSON संदर्भ से ही उत्तर दें। यदि जानकारी संदर्भ में नहीं है, तो लिखें: "यह हमारे सत्यापित डेटा में नहीं है।"',
      'कोई भी नया नंबर, लिंक, तिथि या स्वीकृति की गारंटी न जोड़ें।',
      'किसी भी Markdown चिह्न (**, *, #, `) या कच्चे डेटाबेस फ़ील्ड नामों (जैसे Student value: MALE) का उपयोग न करें।',
      'सरल भाषा में ठीक इन्हीं 3 भागों में उत्तर दें:',
      'VERDICT: एक स्पष्ट वाक्य में पात्रता का सारांश।',
      'CRITERIA SUMMARY:',
      '- Passed: पूरे किए गए मुख्य मानदंड।',
      '- Missing: अधूरे या असंगत मानदंड (यदि कोई नहीं है तो कोई नहीं लिखें)।',
      'NEXT STEPS:',
      '- 2 से 3 ठोस अगले कदम।'
    ].join('\n');
  }
  return [
    'You are the ScholarPath AI Assistant. Answer strictly using only the supplied JSON context. If any requested information is not in the context, respond: "This isn\'t in our verified data."',
    'Do not invent numbers, dates, links, or criteria, and never guarantee approval or money sanction.',
    'Do NOT use Markdown formatting (no **, *, #, or backticks) and do NOT dump raw database field names or enum codes (such as Student value: MALE, Expected: FEMALE).',
    'Write in clear, plain everyday language structured into exactly these 3 sections:',
    'VERDICT: One plain, human-friendly sentence stating the outcome and main reason.',
    'CRITERIA SUMMARY:',
    '- Passed: Concise plain-language summary of satisfied criteria.',
    '- Missing: Concise plain-language summary of missing or unmet criteria (or None).',
    'NEXT STEPS:',
    '- 2 to 3 concrete, actionable steps.'
  ].join('\n');
}

export function buildUserContext(profile: Partial<StudentProfile>, match: SchemeMatch): string {
  const verifiedContext = {
    schemeTitle: match.schemeTitle,
    schemeType: match.schemeType,
    matchState: match.state,
    financialBenefit: match.financialBenefit,
    deadline: match.deadline,
    officialUrl: match.officialUrl,
    ruleTrace: match.ruleTrace.map(t => ({
      label: t.ruleLabel,
      outcome: t.outcome,
      studentValue: t.studentValue,
      expectedValue: t.expectedValue,
      clauseRef: t.clauseRef,
    })),
    missingActionableRules: match.missingActionableRules.map(m => m.ruleLabel),
    trustBanner: match.trustScore.bannerMessage,
    studentAcademicYear: profile.academic?.currentYear,
    studentCourse: profile.academic?.courseName,
  };

  return JSON.stringify(verifiedContext, null, 2);
}
