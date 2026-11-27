export type EventFormFieldInput = {
  fieldKey: string;
  fieldType: string;
  isRequired: boolean;
  options: string[];
};

export function validateEventFormAnswers(fields: EventFormFieldInput[], answers: Record<string, string>) {
  const allowedKeys = new Set(fields.map((field) => field.fieldKey));
  for (const key of Object.keys(answers)) if (!allowedKeys.has(key)) return { valid: false as const, fieldKey: key };
  for (const field of fields) {
    const answer = (answers[field.fieldKey] ?? "").trim();
    if (field.isRequired && !answer) return { valid: false as const, fieldKey: field.fieldKey };
    if (!answer) continue;
    if (field.fieldType === "email" && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(answer)) return { valid: false as const, fieldKey: field.fieldKey };
    if (field.fieldType === "url" && !/^https?:\/\//i.test(answer)) return { valid: false as const, fieldKey: field.fieldKey };
    if (field.fieldType === "number" && !Number.isFinite(Number(answer))) return { valid: false as const, fieldKey: field.fieldKey };
    if (field.fieldType === "select" && !field.options.includes(answer)) return { valid: false as const, fieldKey: field.fieldKey };
  }
  return { valid: true as const };
}
