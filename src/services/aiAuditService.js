const GROQ_CHAT_COMPLETIONS_URL = 'https://api.groq.com/openai/v1/chat/completions';

function buildFallbackSummary(payload = {}) {
  const {
    studentName = 'Student',
    matricNo = 'N/A',
    semester = 'N/A',
    completedCourses = [],
    earnedCredits = 0,
    targetCourse = null,
    auditStatus = 'REVIEWED',
    blockedPrerequisites = [],
    unlockedCourses = []
  } = payload;

  const completedList =
    completedCourses.length > 0
      ? completedCourses.map((c) => `${c.courseCode} (${c.creditUnits ?? 0} cr)`).join(', ')
      : 'None';

  const parts = [
    `Academic Audit Summary for ${studentName} (${matricNo}) — Semester: ${semester}.`,
    `Completed Courses: ${completedList}; Total Earned Credits: ${earnedCredits}.`,
    `Status: ${auditStatus}.`
  ];

  if (targetCourse) {
    const prereqText = targetCourse.prerequisiteCode || 'None';
    parts.push(
      `Target Course: ${targetCourse.courseCode} (${targetCourse.title || 'Course'}) [Prerequisite: ${prereqText}].`
    );
  }

  if (blockedPrerequisites.length > 0) {
    parts.push(`Blocked / Missing Prerequisites: ${blockedPrerequisites.join(', ')}.`);
  }

  if (unlockedCourses.length > 0) {
    parts.push(`Unlocked / Eligible Courses: ${unlockedCourses.join(', ')}.`);
  }

  return parts.join(' ');
}

export async function generateAuditSummary(payload = {}) {
  const fallback = buildFallbackSummary(payload);
  const apiKey = (process.env.GROQ_API_KEY || process.env.GROQ_KEY)?.trim();
  const model = process.env.GROQ_MODEL?.trim() || 'llama-3.3-70b-versatile';

  if (!apiKey) {
    return fallback;
  }

  const systemPrompt =
    'You are an academic prerequisite and course registration auditor. Write a clear, concise 2-4 sentence audit summary using only the provided facts. Do not invent grades, credits, or courses.';

  const userPrompt = JSON.stringify(
    {
      studentName: payload.studentName ?? null,
      matricNo: payload.matricNo ?? null,
      semester: payload.semester ?? null,
      completedCourses: payload.completedCourses ?? [],
      earnedCredits: payload.earnedCredits ?? 0,
      registeredCredits: payload.registeredCredits ?? 0,
      targetCourse: payload.targetCourse ?? null,
      auditStatus: payload.auditStatus ?? 'AUDIT_CHECK',
      blockedPrerequisites: payload.blockedPrerequisites ?? [],
      unlockedCourses: payload.unlockedCourses ?? [],
      notes: payload.notes ?? null
    },
    null,
    2
  );

  try {
    const response = await fetch(GROQ_CHAT_COMPLETIONS_URL, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${apiKey}`
      },
      body: JSON.stringify({
        model,
        temperature: 0.2,
        max_tokens: 220,
        messages: [
          { role: 'system', content: systemPrompt },
          { role: 'user', content: userPrompt }
        ]
      }),
      signal: AbortSignal.timeout(8000)
    });

    if (!response.ok) {
      const errBody = await response.text().catch(() => '');
      console.warn(
        `[aiAuditService] Groq API returned ${response.status}: ${errBody.slice(0, 200)}`
      );
      return fallback;
    }

    const data = await response.json();
    const content = data?.choices?.[0]?.message?.content?.trim();

    return content && content.length > 0 ? content : fallback;
  } catch (error) {
    console.warn(`[aiAuditService] Falling back to deterministic summary: ${error.message}`);
    return fallback;
  }
}