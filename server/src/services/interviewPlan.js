function clamp(n, min, max) {
  return Math.max(min, Math.min(max, n))
}

const TRACKS = [
  {
    id: 'frontend',
    label: 'Frontend & UI Engineering',
    match: /front[\s-]*end|react(?!\s*native)|next\.?js|angular|vue|ui[\s/]*dev|web developer|design systems|javascript|typescript/i,
    stages: {
      intro: {
        id: 'intro',
        label: 'Introduction',
        guidance: 'Warm opener: ask the candidate to introduce themselves, highlight key frontend work, and share why they want this role.',
        fallback: role => `Welcome! To start, could you introduce yourself, walk me through your background, and share what excites you about this ${role} role?`,
      },
      dsa: {
        id: 'dsa',
        label: 'DSA & JS Fundamentals',
        guidance: 'Ask a practical Data Structures & Algorithms or JavaScript/DOM problem-solving question (e.g., tree traversal, debouncing, hash map lookup, or time/space complexity).',
        fallback: () => 'Let’s move into problem-solving and DSA: suppose you need to flatten and deduplicate a deeply nested tree of UI menu items or detect cyclic dependencies—what data structure and algorithm would you use, and what is the time and space complexity?',
      },
      oop: {
        id: 'oop',
        label: 'OOP & Component Design',
        guidance: 'Ask about OOP/design principles in UI engineering (composition vs. inheritance, encapsulation, state/event modeling, or designing a reusable component API).',
        fallback: () => 'How do you apply object-oriented and modular design principles—like encapsulation, composition over inheritance, and clean interfaces—when designing a reusable component library or shared state layer?',
      },
      role: {
        id: 'role',
        label: 'Role-Specific & Resume',
        guidance: 'Ask a role-specific frontend question grounded in their resume (rendering performance, caching, state management, accessibility, or browser networking).',
        fallback: role => `Looking at your experience for this ${role} role, walk me through your strongest frontend project—how did you optimize rendering performance, state updates, and API error handling?`,
      },
      system: {
        id: 'system',
        label: 'Architecture & Debugging',
        guidance: 'Ask about diagnosing a tricky UI/browser bug or architecting a scalable frontend feature.',
        fallback: () => 'Tell me about a subtle frontend performance bottleneck or race condition you debugged in production—how did you isolate the root cause and verify the fix?',
      },
      behavioral: {
        id: 'behavioral',
        label: 'Behavioral & Wrap-Up',
        guidance: 'Ask a behavioral question on collaboration with design/backend or handling trade-offs under tight deadlines.',
        fallback: () => 'Tell me about a time a designer or backend engineer disagreed with your implementation approach. How did you align on a solution?',
      },
    },
    orderByCount: {
      3: ['intro', 'dsa', 'role'],
      4: ['intro', 'dsa', 'oop', 'role'],
      5: ['intro', 'dsa', 'oop', 'role', 'behavioral'],
      6: ['intro', 'dsa', 'oop', 'role', 'system', 'behavioral'],
      7: ['intro', 'dsa', 'oop', 'role', 'role', 'system', 'behavioral'],
      8: ['intro', 'dsa', 'dsa', 'oop', 'role', 'role', 'system', 'behavioral'],
    },
  },
  {
    id: 'ai_data',
    label: 'AI, ML & Data',
    match: /\b(ai|ml|nlp|bi)\b|machine learning|deep learning|generative ai|llm|computer vision|data scientist|data analyst|data engineer|analytics engineer|mlops|quantitative/i,
    stages: {
      intro: {
        id: 'intro',
        label: 'Introduction',
        guidance: 'Warm opener: ask the candidate to introduce themselves, summarize their data/AI background, and explain their interest in this role.',
        fallback: role => `Welcome! To start, tell me a bit about yourself, your background with data or AI systems, and why you are targeting this ${role} role.`,
      },
      dsa: {
        id: 'dsa',
        label: 'DSA & Data Coding',
        guidance: 'Ask a DSA, algorithmic complexity, or SQL/data-processing coding question relevant to large datasets.',
        fallback: () => 'For problem-solving and DSA: if you had to compute top-K frequent items or rolling aggregations over a stream of millions of events, which data structures would you choose and what are the memory and time trade-offs?',
      },
      oop: {
        id: 'fundamentals',
        label: 'Core ML / Data Modeling',
        guidance: 'Ask about core ML/data modeling and modular code design (evaluation metrics, bias-variance, schema design, or OOP abstractions for pipelines).',
        fallback: role => `For a ${role}, how do you structure data or model pipelines cleanly using modular/OOP abstractions, and how do you guard against data leakage or silent quality drift?`,
      },
      role: {
        id: 'role',
        label: 'Role-Specific & Resume',
        guidance: 'Ask a deep-dive question tied to their resume and the target AI/Data role (model serving, RAG evaluation, ETL reliability, or SQL optimization).',
        fallback: role => `Walk me through the most impactful project on your resume for this ${role} position—what trade-offs did you make around accuracy, latency, and cost?`,
      },
      system: {
        id: 'system',
        label: 'Pipeline & Production Debug',
        guidance: 'Ask how they debug production data anomalies, latency spikes, or model regressions.',
        fallback: () => 'Describe a time a pipeline or model behaved unexpectedly in production. How did you isolate the root cause and add monitoring to prevent recurrence?',
      },
      behavioral: {
        id: 'behavioral',
        label: 'Behavioral & Wrap-Up',
        guidance: 'Ask how they communicate technical uncertainty or push back on unrealistic product expectations.',
        fallback: () => 'Tell me about a time stakeholders pushed for a quick metric or model launch that had data risks. How did you handle that conversation?',
      },
    },
    orderByCount: {
      3: ['intro', 'dsa', 'role'],
      4: ['intro', 'dsa', 'oop', 'role'],
      5: ['intro', 'dsa', 'oop', 'role', 'behavioral'],
      6: ['intro', 'dsa', 'oop', 'role', 'system', 'behavioral'],
      7: ['intro', 'dsa', 'oop', 'role', 'role', 'system', 'behavioral'],
      8: ['intro', 'dsa', 'dsa', 'oop', 'role', 'role', 'system', 'behavioral'],
    },
  },
  {
    id: 'cloud_sec',
    label: 'Cloud, DevOps & Security',
    match: /devops|sre|site reliability|cloud|platform engineer|infrastructure|kubernetes|linux|network|security|appsec|cybersecurity|penetration|soc\b|grc/i,
    stages: {
      intro: {
        id: 'intro',
        label: 'Introduction',
        guidance: 'Warm opener: ask the candidate to introduce themselves and summarize the production systems or security environments they have worked on.',
        fallback: role => `Welcome! Could you start by introducing yourself and sharing the kinds of systems or infrastructure you’ve owned leading up to this ${role} role?`,
      },
      dsa: {
        id: 'fundamentals',
        label: 'Systems & Networking',
        guidance: 'Ask a foundational OS, Linux, networking (DNS/TCP/TLS), or scripting/DSA automation question.',
        fallback: () => 'Let’s cover core fundamentals: walk me through what happens at the network and OS level when a client makes an HTTPS request that suddenly starts timing out.',
      },
      oop: {
        id: 'architecture',
        label: 'Reliability & Security Design',
        guidance: 'Ask about fault tolerance, CI/CD, container orchestration, or security architecture (least privilege, secrets, threat modeling).',
        fallback: () => 'How do you design deployment pipelines and service boundaries so a bad release or compromised credential has minimal blast radius?',
      },
      role: {
        id: 'role',
        label: 'Role-Specific & Resume',
        guidance: 'Ask a role-specific deep-dive grounded in their resume projects and tools.',
        fallback: role => `Looking at your resume for this ${role} role, walk me through the hardest infrastructure or security problem you solved end to end.`,
      },
      system: {
        id: 'system',
        label: 'Incident Troubleshooting',
        guidance: 'Ask a real-world debugging or incident-response scenario.',
        fallback: () => 'Suppose p99 latency spikes 10x after a deployment with no obvious error logs. How do you triage and isolate the bottleneck step by step?',
      },
      behavioral: {
        id: 'behavioral',
        label: 'Behavioral & Wrap-Up',
        guidance: 'Ask about blameless postmortems, cross-team trade-offs, or handling high-pressure incidents.',
        fallback: () => 'Tell me about a high-pressure incident or security issue you handled—what did you change afterward so the team wouldn’t hit it again?',
      },
    },
    orderByCount: {
      3: ['intro', 'dsa', 'role'],
      4: ['intro', 'dsa', 'oop', 'role'],
      5: ['intro', 'dsa', 'oop', 'role', 'behavioral'],
      6: ['intro', 'dsa', 'oop', 'role', 'system', 'behavioral'],
      7: ['intro', 'dsa', 'oop', 'role', 'role', 'system', 'behavioral'],
      8: ['intro', 'dsa', 'dsa', 'oop', 'role', 'role', 'system', 'behavioral'],
    },
  },
  {
    id: 'swe',
    label: 'Software Engineering',
    match: /software|sde|swe|developer|programmer|full[\s-]*stack|mern|mean|backend|back[\s-]*end|java|python|spring|golang|\bgo\b|rust|c\+\+|c#|\.net|php|laravel|ruby|rails|node|graphql|api engineer|architect|mobile|ios|android|flutter|react native|kotlin|sdet|qa|automation test|performance test|embedded|firmware|iot|robotics|game|unity|unreal|graphics|ar\s*\/\s*vr|blockchain|web3|smart contract|salesforce/i,
    stages: {
      intro: {
        id: 'intro',
        label: 'Introduction',
        guidance: 'Warm opener: ask the candidate to introduce themselves, summarize their background/projects, and share why they are applying for this role.',
        fallback: role => `Welcome! To start, please introduce yourself, walk me briefly through your background, and share why you’re interested in this ${role} role.`,
      },
      dsa: {
        id: 'dsa',
        label: 'DSA',
        guidance: 'Ask a Data Structures & Algorithms question (e.g., hash maps, sliding window, trees/graphs, heaps, or dynamic programming), probing approach, edge cases, and Big-O time/space complexity.',
        fallback: () => 'Let’s dive into Data Structures and Algorithms: suppose you need to design an LRU cache or find the top-K most frequent requests in O(n) or O(n log k) time—which data structures would you combine, and what are the time and space complexities?',
      },
      oop: {
        id: 'oop',
        label: 'OOP & Design',
        guidance: 'Ask an Object-Oriented Programming & Design question (encapsulation, polymorphism, inheritance vs. composition, SOLID principles, or designing clean classes/interfaces for a real feature).',
        fallback: () => 'Moving to Object-Oriented Programming: when designing a payment processor or notification system with multiple providers, how would you apply abstraction, polymorphism, and composition over inheritance to keep the code extensible?',
      },
      role: {
        id: 'role',
        label: 'Role-Specific & Resume',
        guidance: 'Ask a role-specific technical question tied directly to the candidate’s resume stack and the target role (e.g., REST/DB indexing/concurrency for backend, full-stack architecture, memory/threading for systems, testing strategies for SDET).',
        fallback: role => `Now for a ${role}-specific deep dive: walk me through the strongest project on your resume—what architecture, database, or API trade-offs did you own, and how did you measure its performance?`,
      },
      system: {
        id: 'system',
        label: 'System Design & Debugging',
        guidance: 'Ask about scaling a system under load, caching/queues, or isolating a tough production bug.',
        fallback: () => 'Suppose one of your core APIs starts slowing down under 10x traffic. How would you diagnose the bottleneck across application code, caching, and database queries?',
      },
      behavioral: {
        id: 'behavioral',
        label: 'Behavioral & Wrap-Up',
        guidance: 'Ask a behavioral question on ownership, code review disagreement, or technical trade-offs under a tight deadline.',
        fallback: () => 'Tell me about a time you had to make a tough technical trade-off under a tight deadline or resolve a technical disagreement with a teammate. What did you do and what did you learn?',
      },
    },
    orderByCount: {
      3: ['intro', 'dsa', 'oop'],
      4: ['intro', 'dsa', 'oop', 'role'],
      5: ['intro', 'dsa', 'oop', 'role', 'behavioral'],
      6: ['intro', 'dsa', 'oop', 'role', 'system', 'behavioral'],
      7: ['intro', 'dsa', 'dsa', 'oop', 'role', 'system', 'behavioral'],
      8: ['intro', 'dsa', 'dsa', 'oop', 'role', 'role', 'system', 'behavioral'],
    },
  },
  {
    id: 'general',
    label: 'Role-Structured',
    match: /.*/,
    stages: {
      intro: {
        id: 'intro',
        label: 'Introduction',
        guidance: 'Warm opener: ask the candidate to introduce themselves, highlight relevant experience, and explain their interest in this role.',
        fallback: role => `Welcome! To start, could you introduce yourself and tell me what brings you to this ${role} role?`,
      },
      dsa: {
        id: 'fundamentals',
        label: 'Core Fundamentals',
        guidance: 'Ask a foundational question testing core frameworks, domain concepts, or structured problem-solving for this role.',
        fallback: role => `Let’s start with core ${role} fundamentals: what framework or structured process do you rely on when tackling an ambiguous problem from scratch?`,
      },
      oop: {
        id: 'methodology',
        label: 'Execution & Craft',
        guidance: 'Ask how they structure deliverables, measure quality, and balance competing constraints.',
        fallback: role => `In a ${role} role, how do you define success metrics early and decide what to cut when scope or timeline gets tight?`,
      },
      role: {
        id: 'role',
        label: 'Role-Specific & Resume',
        guidance: 'Ask a deep-dive question grounded in a specific initiative or achievement on their resume.',
        fallback: role => `Walk me through the achievement on your resume most relevant to this ${role} position—what did you personally own and what measurable outcome did it drive?`,
      },
      system: {
        id: 'scenario',
        label: 'Scenario & Trade-Offs',
        guidance: 'Ask a realistic job scenario or stakeholder trade-off question.',
        fallback: () => 'Imagine two high-priority stakeholders have conflicting goals for the same deliverable. How do you evaluate the trade-offs and align everyone?',
      },
      behavioral: {
        id: 'behavioral',
        label: 'Behavioral & Wrap-Up',
        guidance: 'Ask a behavioral question about feedback, ownership, or overcoming a setback.',
        fallback: () => 'Tell me about a time a project or initiative didn’t go as planned. How did you respond and what would you do differently today?',
      },
    },
    orderByCount: {
      3: ['intro', 'dsa', 'role'],
      4: ['intro', 'dsa', 'role', 'behavioral'],
      5: ['intro', 'dsa', 'oop', 'role', 'behavioral'],
      6: ['intro', 'dsa', 'oop', 'role', 'system', 'behavioral'],
      7: ['intro', 'dsa', 'oop', 'role', 'role', 'system', 'behavioral'],
      8: ['intro', 'dsa', 'oop', 'role', 'role', 'system', 'behavioral', 'behavioral'],
    },
  },
]

export function getInterviewTrack(role = 'Software Engineer') {
  const cleanRole = String(role || 'Software Engineer').trim() || 'Software Engineer'
  return TRACKS.find(t => t.match.test(cleanRole)) || TRACKS[TRACKS.length - 1]
}

export function buildInterviewBlueprint(role = 'Software Engineer', minutes = 20) {
  const cleanRole = String(role || 'Software Engineer').trim() || 'Software Engineer'
  const count = clamp(Math.round((Number(minutes) || 20) / 5) + 1, 3, 8)
  const track = getInterviewTrack(cleanRole)
  const keys = track.orderByCount[count] || track.orderByCount[5]

  // When a 10-minute SWE interview has 3 slots, fold role-specific context into slot 3 alongside OOP.
  const stages = keys.map((key, idx) => {
    const template = track.stages[key]
    const isFoldedSweSlot = track.id === 'swe' && count === 3 && idx === 2
    return {
      index: idx,
      id: isFoldedSweSlot ? 'oop_role' : template.id,
      label: isFoldedSweSlot ? 'OOP & Role-Specific' : template.label,
      guidance: isFoldedSweSlot
        ? `${template.guidance} Connect it directly to the candidate’s resume or ${cleanRole} work.`
        : template.guidance,
      fallbackQuestion: template.fallback(cleanRole),
    }
  })

  return {
    role: cleanRole,
    minutes: Number(minutes) || 20,
    trackId: track.id,
    trackLabel: track.label,
    count,
    stages,
  }
}

export function normalizeStageList(blueprint, questions = []) {
  const list = Array.isArray(questions) ? questions : []
  return blueprint.stages.map((stage, idx) => ({
    index: idx,
    id: stage.id,
    label: stage.label,
    question: String(list[idx] || stage.fallbackQuestion),
  }))
}
