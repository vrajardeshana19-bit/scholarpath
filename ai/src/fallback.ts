import { SchemeMatch } from '@scholarpath/engine';

export type ExplanationLanguage = 'en' | 'kn' | 'hi';

function summarizeLabels(labels: string[], emptyLabel: string): string {
  const unique = Array.from(new Set(labels.map((l) => l.trim()).filter(Boolean)));
  if (unique.length === 0) return emptyLabel;
  return unique.slice(0, 4).join('; ');
}

function buildStructuredText(
  verdict: string,
  passedSummary: string,
  missingSummary: string,
  nextSteps: string[],
  labels: { passed: string; missing: string }
): string {
  return [
    `VERDICT: ${verdict}`,
    'CRITERIA SUMMARY:',
    `- ${labels.passed}: ${passedSummary}`,
    `- ${labels.missing}: ${missingSummary}`,
    'NEXT STEPS:',
    ...nextSteps.map((step) => `- ${step}`)
  ].join('\n');
}

/**
 * Generates a clean, structured, plain-language deterministic fallback explanation
 * in the requested language without raw Markdown asterisks or database field dumps.
 */
export function getDeterministicFallback(
  match: SchemeMatch,
  language: ExplanationLanguage = 'en'
): string {
  const passedLabels = match.ruleTrace
    .filter((r) => r.outcome === 'PASS')
    .map((r) => r.ruleLabel);
  const missingLabels = [
    ...match.failedRules.map((r) => r.ruleLabel),
    ...match.missingActionableRules.map((r) => r.ruleLabel),
    ...match.unknownRules.map((r) => r.ruleLabel)
  ];

  if (language === 'hi') {
    const passed = summarizeLabels(passedLabels, 'अभी कोई मानदंड सत्यापित नहीं है');
    const missing = summarizeLabels(missingLabels, 'कोई नहीं');
    if (match.state === 'ELIGIBLE') {
      return buildStructuredText(
        `आप ${match.schemeTitle} की सभी प्रकाशित शर्तों को पूरा करते हैं (वार्षिक लाभ: Rs ${match.financialBenefit}, अंतिम तिथि: ${match.deadline})। अंतिम स्वीकृति आधिकारिक प्राधिकरण द्वारा तय की जाती है।`,
        passed,
        missing,
        [
          `${match.officialUrl} पर दिशानिर्देश देखें और ${match.deadline} से पहले ऑनलाइन आवेदन करें।`,
          'सत्यापन के लिए सभी आवश्यक प्रमाणपत्र तैयार रखें।'
        ],
        { passed: 'पूरे मानदंड', missing: 'अधूरे मानदंड' }
      );
    }
    if (match.state === 'NEARLY_ELIGIBLE') {
      return buildStructuredText(
        `आप ${match.schemeTitle} के लिए लगभग पात्र (Nearly Eligible) हैं और अधूरे दस्तावेज़ या शर्तें पूरी करने पर पात्र बन सकते हैं (अंतिम तिथि: ${match.deadline})।`,
        passed,
        missing,
        [
          `ये आवश्यक शर्तें या दस्तावेज़ पूरे करें: ${missing}।`,
          `दस्तावेज़ तैयार होने के बाद ${match.deadline} से पहले ${match.officialUrl} पर आवेदन करें।`
        ],
        { passed: 'पूरे मानदंड', missing: 'अधूरे मानदंड' }
      );
    }
    if (match.state === 'NEEDS_VERIFICATION') {
      return buildStructuredText(
        `${match.schemeTitle} की पात्रता की पुष्टि के लिए आपकी प्रोफ़ाइल के कुछ अधूरे विवरणों का सत्यापन आवश्यक है।`,
        passed,
        missing,
        [
          'अपनी प्रोफ़ाइल और सर्टिफिकेट पासपोर्ट में छूटे हुए विवरण अपडेट करें।',
          'अपडेट के बाद पात्रता दोबारा जाँचें।'
        ],
        { passed: 'पूरे मानदंड', missing: 'सत्यापन आवश्यक' }
      );
    }
    return buildStructuredText(
      `आपकी प्रोफ़ाइल वर्तमान में ${match.schemeTitle} के प्रकाशित मानदंडों से मेल नहीं खाती।`,
      passed,
      missing,
      [
        `आधिकारिक पात्रता विवरण के लिए ${match.officialUrl} देखें।`,
        'योजना निर्देशिका में अपनी प्रोफ़ाइल से मेल खाने वाली अन्य छात्रवृत्तियाँ देखें।'
      ],
      { passed: 'पूरे मानदंड', missing: 'असंगत मानदंड' }
    );
  }

  if (language === 'kn') {
    const passed = summarizeLabels(passedLabels, 'ಇನ್ನೂ ಯಾವುದೇ ಮಾನದಂಡ ದೃಢೀಕರಿಸಲಾಗಿಲ್ಲ');
    const missing = summarizeLabels(missingLabels, 'ಯಾವುದೂ ಇಲ್ಲ');
    if (match.state === 'ELIGIBLE') {
      return buildStructuredText(
        `ನೀವು ${match.schemeTitle} ಯೋಜನೆಯ ಎಲ್ಲಾ ಪ್ರಕಟಿತ ಅರ್ಹತಾ ಮಾನದಂಡಗಳನ್ನು ಪೂರೈಸುತ್ತೀರಿ (ವಾರ್ಷಿಕ ಸೌಲ್ಯ: Rs ${match.financialBenefit}, ಕೊನೆಯ ದಿನಾಂಕ: ${match.deadline}). ಅಂತಿಮ ಅರ್ಹತೆಯನ್ನು ಅಧಿಕೃತ ಪ್ರಾಧಿಕಾರವು ನಿರ್ಧರಿಸುತ್ತದೆ.`,
        passed,
        missing,
        [
          `${match.officialUrl} ಪೋರ್ಟಲ್‌ನಲ್ಲಿ ಮಾರ್ಗಸೂಚಿಗಳನ್ನು ಪರಿಶೀಲಿಸಿ ${match.deadline} ರೊಳಗೆ ಅರ್ಜಿ ಸಲ್ಲಿಸಿ.`,
          'ಪರಿಶೀಲನೆಗಾಗಿ ಅಗತ್ಯವಿರುವ ಎಲ್ಲಾ ಪ್ರಮಾಣಪತ್ರಗಳನ್ನು ಸಿದ್ಧವಾಗಿಡಿ.'
        ],
        { passed: 'ಪೂರೈಸಿದ ಮಾನದಂಡಗಳು', missing: 'ಬಾಕಿ ಮಾನದಂಡಗಳು' }
      );
    }
    if (match.state === 'NEARLY_ELIGIBLE') {
      return buildStructuredText(
        `ನೀವು ${match.schemeTitle} ಯೋಜನೆಗೆ ಬಹುತೇಕ ಅರ್ಹರಾಗಿದ್ದೀರಿ (Nearly Eligible); ಬಾಕಿ ಇರುವ ದಾಖಲೆಗಳು ಅಥವಾ ಶರತ್ತುಗಳನ್ನು ಪೂರೈಸಿದರೆ ಅರ್ಹರಾಗಬಹುದು (ಕೊನೆಯ ದಿನಾಂಕ: ${match.deadline}).`,
        passed,
        missing,
        [
          `ಬಾಕಿ ಇರುವ ಅಂಶಗಳನ್ನು ಪೂರ್ಣಗೊಳಿಸಿ: ${missing}.`,
          `ದಾಖಲೆಗಳು ಸಿದ್ಧವಾದ ನಂತರ ${match.deadline} ರೊಳಗೆ ${match.officialUrl} ನಲ್ಲಿ ಅರ್ಜಿ ಸಲ್ಲಿಸಿ.`
        ],
        { passed: 'ಪೂರೈಸಿದ ಮಾನದಂಡಗಳು', missing: 'ಬಾಕಿ ಮಾನದಂಡಗಳು' }
      );
    }
    if (match.state === 'NEEDS_VERIFICATION') {
      return buildStructuredText(
        `${match.schemeTitle} ಯೋಜನೆಯ ಅರ್ಹತೆ ದೃಢೀಕರಿಸಲು ನಿಮ್ಮ ಪ್ರೊಫೈಲ್‌ನಲ್ಲಿನ ಬಾಕಿ ವಿವರಗಳ ಪರಿಶೀಲನೆ ಅಗತ್ಯವಿದೆ.`,
        passed,
        missing,
        [
          'ನಿಮ್ಮ ಪ್ರೊಫೈಲ್ ಮತ್ತು ಪ್ರಮಾಣಪತ್ರ ಪಾಸ್‌ಪೋರ್ಟ್ ವಿವರಗಳನ್ನು ನವೀಕರಿಸಿ.',
          'ನವೀಕರಿಸಿದ ನಂತರ ಅರ್ಹತೆಯನ್ನು ಮರುಪರಿಶೀಲಿಸಿ.'
        ],
        { passed: 'ಪೂರೈಸಿದ ಮಾನದಂಡಗಳು', missing: 'ಪರಿಶೀಲನೆ ಅಗತ್ಯ' }
      );
    }
    return buildStructuredText(
      `ನಿಮ್ಮ ಪ್ರೊಫೈಲ್ ಪ್ರಸ್ತುತ ${match.schemeTitle} ಯೋಜನೆಯ ಪ್ರಕಟಿತ ಮಾನದಂಡಗಳಿಗೆ ಹೊಂದಿಕೆಯಾಗುವುದಿಲ್ಲ.`,
      passed,
      missing,
      [
        `ಅಧಿಕೃತ ಮಾರ್ಗಸೂಚಿಗಳಿಗಾಗಿ ${match.officialUrl} ನೋಡಿ.`,
        'ನಿಮ್ಮ ಪ್ರೊಫೈಲ್‌ಗೆ ಹೊಂದಿಕೆಯಾಗುವ ಇತರ ವಿದ್ಯಾರ್ಥಿವೇತನಗಳನ್ನು ಎಕ್ಸ್‌ಪ್ಲೋರ್ ಮಾಡಿ.'
      ],
      { passed: 'ಪೂರೈಸಿದ ಮಾನದಂಡಗಳು', missing: 'ಹೊಂದಿಕೆಯಾಗದ ಮಾನದಂಡಗಳು' }
    );
  }

  // English (default)
  const passedEn = summarizeLabels(passedLabels, 'No verified rules matched yet');
  const missingEn = summarizeLabels(missingLabels, 'None');

  if (match.state === 'ELIGIBLE') {
    return buildStructuredText(
      `You qualify for ${match.schemeTitle} based on all published criteria (annual benefit: Rs ${match.financialBenefit}, deadline: ${match.deadline}); final sanction rests with the official authority.`,
      passedEn,
      missingEn,
      [
        `Review guidelines and submit your application at ${match.officialUrl} before ${match.deadline}.`,
        'Keep your verified certificates and marksheets ready for authority upload.'
      ],
      { passed: 'Passed', missing: 'Missing' }
    );
  }

  if (match.state === 'NEARLY_ELIGIBLE') {
    return buildStructuredText(
      `You are Nearly Eligible for ${match.schemeTitle} and can unlock it once the remaining actionable requirement is completed before ${match.deadline}.`,
      passedEn,
      missingEn,
      [
        `Complete or verify the remaining item(s): ${missingEn}.`,
        `Once ready, apply online at ${match.officialUrl} before ${match.deadline}.`
      ],
      { passed: 'Passed', missing: 'Missing' }
    );
  }

  if (match.state === 'NEEDS_VERIFICATION') {
    return buildStructuredText(
      `Your eligibility for ${match.schemeTitle} needs verification because some profile or document details are incomplete.`,
      passedEn,
      missingEn,
      [
        'Update the missing profile fields or register your certificates in Certificate Passport.',
        'Re-run eligibility evaluation to confirm your match status.'
      ],
      { passed: 'Passed', missing: 'Needs Verification' }
    );
  }

  return buildStructuredText(
    `Your profile does not currently match the published criteria for ${match.schemeTitle}.`,
    passedEn,
    missingEn,
    [
      `Check official scheme criteria at ${match.officialUrl} if your circumstances change.`,
      'Browse the Scheme Directory for other central and state scholarships matching your profile.'
    ],
    { passed: 'Passed', missing: 'Unmet Criteria' }
  );
}
