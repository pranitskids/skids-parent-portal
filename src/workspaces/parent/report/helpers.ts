// Family-report helpers ported from @skids/shared/glossary (the portal does not depend on the shared package).

/** Family-facing organ names (Leap's ORGAN_LABELS, verbatim). Unknown codes fall back to the code itself. */
export const ORGAN_LABELS: Record<string, string> = {
  ANTHROPOMETRY: 'Growth', VITALS: 'Vitals', EYE: 'Eyes', EAR: 'Ears', HEARING: 'Hearing', DENTAL: 'Dental',
  THROAT: 'Throat', HEART: 'Heart', LUNGS: 'Lungs', DOCUMENTS: 'Vaccine & documents', RESPIRATORY: 'Respiratory',
  CARDIOPULMONARY: 'Heart and lungs', NUTRITION: 'Nutrition', ABDOMINAL: 'Abdomen', ENT: 'Ear, nose and throat',
  SKIN: 'Skin', HAIR: 'Hair and scalp', BEHAVIORAL: 'Behavioral', LEARNING: 'Learning',
};
export const organLabel = (organ: string) => ORGAN_LABELS[organ.toUpperCase()] ?? organ;

export const FAMILY_LANE_LABEL: Record<string, string> = { physical: 'Physical', dental: 'Dental', behavioural: 'Behaviour & learning' };

/** Family "Next steps": only what the doctor recorded (a referral specialty, or the checks to redo). */
export function doctorNextSteps(
  lanes: ReadonlyArray<{ readonly lane: string; readonly signed: boolean; readonly decision?: string; readonly referredSpecialty?: string | null; readonly recaptureModules?: readonly string[] }>,
  firstName: string,
): string[] {
  return lanes.flatMap((l) => {
    const label = FAMILY_LANE_LABEL[l.lane] ?? l.lane;
    if (!l.signed) return [];
    if (l.decision === 'referred' && l.referredSpecialty) return [`${label}: the doctor referred ${firstName} to ${l.referredSpecialty}.`];
    if (l.decision === 'recapture' && l.recaptureModules?.length) return [`${label}: these checks will be done again: ${l.recaptureModules.map(organLabel).join(', ')}.`];
    return [];
  });
}
