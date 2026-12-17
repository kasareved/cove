const FRONTEND_RE = /front[\s-]*end|react(?!\s*native)|next\.?js|angular|vue|ui[\s/]*dev|web developer|design systems|javascript|typescript/i
const AI_DATA_RE = /\b(ai|ml|nlp|bi)\b|machine learning|deep learning|generative ai|llm|computer vision|data scientist|data analyst|data engineer|analytics engineer|mlops|quantitative/i
const CLOUD_SEC_RE = /devops|sre|site reliability|cloud|platform engineer|infrastructure|kubernetes|linux|network|security|appsec|cybersecurity|penetration|soc\b|grc/i
const SWE_RE = /software|sde|swe|developer|programmer|full[\s-]*stack|mern|mean|backend|back[\s-]*end|java|python|spring|golang|\bgo\b|rust|c\+\+|c#|\.net|php|laravel|ruby|rails|node|graphql|api engineer|architect|mobile|ios|android|flutter|react native|kotlin|sdet|qa|automation test|performance test|embedded|firmware|iot|robotics|game|unity|unreal|graphics|ar\s*\/\s*vr|blockchain|web3|smart contract|salesforce/i

const STAGE_TEMPLATES = {
  frontend: {
    trackLabel: 'Frontend & UI Engineering',
    labels: {
      intro: 'Introduction',
      dsa: 'DSA & JS Fundamentals',
      oop: 'OOP & Component Design',
      role: 'Role-Specific & Resume',
      system: 'Architecture & Debugging',
      behavioral: 'Behavioral & Wrap-Up',
    },
    orders: {
      3: ['intro', 'dsa', 'role'],
      4: ['intro', 'dsa', 'oop', 'role'],
      5: ['intro', 'dsa', 'oop', 'role', 'behavioral'],
      6: ['intro', 'dsa', 'oop', 'role', 'system', 'behavioral'],
      7: ['intro', 'dsa', 'oop', 'role', 'role', 'system', 'behavioral'],
      8: ['intro', 'dsa', 'dsa', 'oop', 'role', 'role', 'system', 'behavioral'],
    },
  },
  ai_data: {
    trackLabel: 'AI, ML & Data',
    labels: {
      intro: 'Introduction',
      dsa: 'DSA & Data Coding',
      oop: 'Core ML / Data Modeling',
      role: 'Role-Specific & Resume',
      system: 'Pipeline & Production Debug',
      behavioral: 'Behavioral & Wrap-Up',
    },
    orders: {
      3: ['intro', 'dsa', 'role'],
      4: ['intro', 'dsa', 'oop', 'role'],
      5: ['intro', 'dsa', 'oop', 'role', 'behavioral'],
      6: ['intro', 'dsa', 'oop', 'role', 'system', 'behavioral'],
      7: ['intro', 'dsa', 'oop', 'role', 'role', 'system', 'behavioral'],
      8: ['intro', 'dsa', 'dsa', 'oop', 'role', 'role', 'system', 'behavioral'],
    },
  },
  cloud_sec: {
    trackLabel: 'Cloud, DevOps & Security',
    labels: {
      intro: 'Introduction',
      dsa: 'Systems & Networking',
      oop: 'Reliability & Security Design',
      role: 'Role-Specific & Resume',
      system: 'Incident Troubleshooting',
      behavioral: 'Behavioral & Wrap-Up',
    },
    orders: {
      3: ['intro', 'dsa', 'role'],
      4: ['intro', 'dsa', 'oop', 'role'],
      5: ['intro', 'dsa', 'oop', 'role', 'behavioral'],
      6: ['intro', 'dsa', 'oop', 'role', 'system', 'behavioral'],
      7: ['intro', 'dsa', 'oop', 'role', 'role', 'system', 'behavioral'],
      8: ['intro', 'dsa', 'dsa', 'oop', 'role', 'role', 'system', 'behavioral'],
    },
  },
  swe: {
    trackLabel: 'Software Engineering',
    labels: {
      intro: 'Introduction',
      dsa: 'DSA',
      oop: 'OOP & Design',
      role: 'Role-Specific & Resume',
      system: 'System Design & Debugging',
      behavioral: 'Behavioral & Wrap-Up',
    },
    orders: {
      3: ['intro', 'dsa', 'oop'],
      4: ['intro', 'dsa', 'oop', 'role'],
      5: ['intro', 'dsa', 'oop', 'role', 'behavioral'],
      6: ['intro', 'dsa', 'oop', 'role', 'system', 'behavioral'],
      7: ['intro', 'dsa', 'dsa', 'oop', 'role', 'system', 'behavioral'],
      8: ['intro', 'dsa', 'dsa', 'oop', 'role', 'role', 'system', 'behavioral'],
    },
  },
  general: {
    trackLabel: 'Role-Structured',
    labels: {
      intro: 'Introduction',
      dsa: 'Core Fundamentals',
      oop: 'Execution & Craft',
      role: 'Role-Specific & Resume',
      system: 'Scenario & Trade-Offs',
      behavioral: 'Behavioral & Wrap-Up',
    },
    orders: {
      3: ['intro', 'dsa', 'role'],
      4: ['intro', 'dsa', 'role', 'behavioral'],
      5: ['intro', 'dsa', 'oop', 'role', 'behavioral'],
      6: ['intro', 'dsa', 'oop', 'role', 'system', 'behavioral'],
      7: ['intro', 'dsa', 'oop', 'role', 'role', 'system', 'behavioral'],
      8: ['intro', 'dsa', 'oop', 'role', 'role', 'system', 'behavioral', 'behavioral'],
    },
  },
}

function demoQuestionFor(key, role, isSwe) {
  switch (key) {
    case 'intro':
      return `Welcome! To start, please introduce yourself, walk through your background, and share why you are targeting this ${role} role.`
    case 'dsa':
      return isSwe
        ? 'Let’s move into DSA: how would you design an LRU cache or find top-K frequent items, and what are the time and space complexities?'
        : `Let’s cover core fundamentals for a ${role}: how do you break down an unfamiliar problem step by step?`
    case 'oop':
      return isSwe
        ? 'Next, on Object-Oriented Programming: how would you use abstraction, polymorphism, and composition over inheritance to design an extensible notification or payment service?'
        : `How do you structure modular, maintainable work for a ${role}?`
    case 'role':
      return `For this ${role} role, walk me through the strongest project on your resume—what architecture or execution trade-offs did you own?`
    case 'system':
      return 'Describe a tough production bottleneck or bug you diagnosed and how you isolated the root cause.'
    default:
      return 'Tell me about a time you navigated a technical disagreement or tight deadline trade-off. How did you resolve it?'
  }
}

export function getStructuredStages(role = 'Software Engineer', minutes = 20) {
  const cleanRole = String(role || 'Software Engineer').trim() || 'Software Engineer'
  const count = Math.max(3, Math.min(8, Math.round((Number(minutes) || 20) / 5) + 1))

  const trackId = FRONTEND_RE.test(cleanRole)
    ? 'frontend'
    : AI_DATA_RE.test(cleanRole)
      ? 'ai_data'
      : CLOUD_SEC_RE.test(cleanRole)
        ? 'cloud_sec'
        : SWE_RE.test(cleanRole)
          ? 'swe'
          : 'general'

  const spec = STAGE_TEMPLATES[trackId]
  const keys = spec.orders[count] || spec.orders[5]
  const isSwe = trackId === 'swe' || trackId === 'frontend'

  const stages = keys.map((key, index) => {
    const isFoldedSwe = trackId === 'swe' && count === 3 && index === 2
    return {
      index,
      id: isFoldedSwe ? 'oop_role' : key,
      label: isFoldedSwe ? 'OOP & Role-Specific' : spec.labels[key],
      question: demoQuestionFor(key, cleanRole, isSwe),
    }
  })

  return { trackId, trackLabel: spec.trackLabel, stages }
}
