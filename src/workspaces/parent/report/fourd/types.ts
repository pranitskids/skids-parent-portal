// The few types from SKIDS Screen V3's packages/shared/src/types.ts that four-d-mapping.ts and annotations.ts use.
export type RiskCategory = 'no_risk' | 'possible_risk' | 'high_risk';

export type Severity = 'normal' | 'mild' | 'moderate' | 'severe';

export type ModuleType =
  | 'vision'
  | 'neurodevelopment'
  | 'vitals'
  | 'skin'
  | 'ear'
  | 'respiratory'
  | 'motor'
  | 'dental'
  | 'throat'
  | 'nose'
  | 'eyes_external'
  | 'neck'
  | 'hair'
  | 'nails'
  | 'posture'
  | 'abdomen'
  | 'lymph'
  | 'general_appearance'
  | 'height'
  | 'weight'
  | 'spo2'
  | 'hemoglobin'
  | 'hearing'
  | 'bp'
  | 'immunization'
  | 'cardiac'
  | 'pulmonary'
  | 'muac'
  | 'nutrition_intake'
  | 'intervention';

export interface AnnotationChipConfig {
  id: string;
  label: string;
  category: string;
  severity?: boolean;
  locationPin?: boolean;
  icdCode?: string;
}

export interface ModuleAnnotationConfig {
  moduleType: ModuleType;
  chips: AnnotationChipConfig[];
}

/** What computeFourDReport reads (id, name, dob), plus the optional fields fhir-adapter.ts reads. */
export interface Child { id: string; name: string; dob: string; gender?: 'male' | 'female'; location?: string; admissionNumber?: string }
/** What computeFourDReport reads from an observation, plus the optional fields fhir-adapter.ts reads. */
export interface Observation {
  moduleType: ModuleType;
  annotationData?: { selectedChips?: string[]; chipSeverities?: Record<string, Severity> };
  id?: string;
  childId?: string;
  createdAt?: string;
  aiAnnotations?: Array<{ riskCategory?: RiskCategory }>;
}
