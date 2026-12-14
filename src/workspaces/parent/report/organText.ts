// Leap's approved per-organ title, method and 'about' text (skidsleap server/src/parent-app.ts ORGAN_TEXT), verbatim.
// General education about each check, never about the child; doctor-confirmed findings come from the platform.
export const ORGAN_TEXT: Record<string, { title: string; about: string; method: string }> = {
  ANTHROPOMETRY: { title: "Growth & BMI", method: "Digital stadiometer and weighing scale · WHO growth references",
    about: "Monitoring your child's height, weight and Body Mass Index (BMI) is crucial for assessing their growth and development. Did you know that genetics plays a significant role in determining a child's height, but nutrition and overall health are equally important? Regularly tracking these metrics can help identify potential health issues early on." },
  EYE: { title: "Eye", method: "Imaging & video technology",
    about: "Your child's eyesight is vital for their development, influencing their learning and everyday activities. Did you know that the human eye can distinguish about 10 million different colours? Common paediatric eye issues include refractive errors, conjunctivitis and amblyopia. Regular check-ups are important to catch any problems early." },
  ENT: { title: "Ear", method: "Imaging & video technology",
    about: "Ear health is crucial for your child's ability to hear and maintain balance, both of which are essential for development, particularly in language skills. Did you know that the human ear can detect sounds as quiet as a whisper? In India, common ear-related issues include ear infections, impacted earwax and hearing loss." },
  DENTAL: { title: "Mouth & Dental", method: "Visual screening · intra-oral camera",
    about: "Dental health is crucial for your child's overall well-being, impacting their nutrition and speech development. Did you know that enamel, the hard outer layer of teeth, is the hardest substance in the human body? In India, common dental issues include cavities, gum disease and malocclusion." },
  HEART: { title: "Heart", method: "Auscultation technology through AI",
    about: "Your child's heart is a vital organ responsible for pumping blood throughout their body, supplying oxygen and nutrients essential for growth and development. Did you know that a child's heart beats faster than an adult's, with an average rate of 70 to 120 beats per minute? Common heart issues in children include congenital heart defects, arrhythmias and heart murmurs." },
  LUNGS: { title: "Lungs", method: "Auscultation technology through AI",
    about: "Healthy lungs are essential for your child's ability to breathe and engage in physical activities. Did you know that the lungs are made up of millions of tiny air sacs called alveoli? Children breathe faster than adults, taking about 20 to 30 breaths per minute. Common lung issues in children include asthma, pneumonia and bronchitis." },
  SKIN: { title: "Skin", method: "Imaging & video technology",
    about: "The skin is the body's largest organ and acts as the first line of defence against infections and environmental elements. Children's skin is more delicate and sensitive than adult skin, which makes it more prone to rashes, allergies and infections. Proper skin care includes keeping it clean, moisturised and protected." },
  VITALS: { title: "Vitals & Blood", method: "Pulse oximeter · non-invasive haemoglobin (no needle) · BP monitor",
    about: "Vital signs such as pulse, oxygen level and blood pressure show how well your child's body is working. Haemoglobin carries oxygen in the blood; about 1 in 4 school-age children in India (23.5% of those aged 5 to 9) have low haemoglobin, which can cause tiredness and poor concentration." },
  DOCUMENTS: { title: "Records", method: "Vaccination card and documents", about: "Vaccination and health records help your child's doctor see the full picture." },
};
