export const DEMO_PRESETS = [
  {
    id: 'exam-timetable-stem',
    chipLabel: 'Exam Timetable & STEM',
    title: 'Exam Timetable, Lab Weightage & Complexity Notes',
    category: 'Exam Timetable & STEM',
    description: 'Pipe/tab timetable rows, O(n^2) STEM notation, and COE / CGPA academic rules.',
    languageHint: 'en-IN',
    text: `### Department of Computer Science — Exam & Lab Matrix

**Attention Students:** Final timetable released by COE w.e.f. 15th December. Minimum CGPA criteria apply for honors labs, and reference guides are posted at https://portal.university.edu/exams/2026.

| Day | Time | Subject | Room | Instructor |
| --- | --- | --- | --- | --- |
| Monday | 9:30 AM | Data Structures | Lab 204 | Dr. Ananya Rao |
| Tuesday | 11:00 AM | Database Management Systems | Hall B | Prof. Vikram Nair |
| Wednesday | 2:15 PM | Operating Systems | Lab 108 | Dr. Meera Iyer |

Algorithm Complexity Review: Bubble sort runs in O(n^2) time, whereas indexed B-Tree lookup scales cleanly in O(log n) with SQL query planning.

Module Assessment Weightage (Tab-Separated Comparison):

Component	Weightage	Duration	Format
Mid-Semester Exam	30%	90 Mins	Written & SQL Tracing
Lab Practicals	25%	Weekly	Live Implementation
Capstone Project	45%	4 Weeks	Team Demo & Report`,
  },
  {
    id: 'multilingual-campus-notice',
    chipLabel: 'Multilingual Notice',
    title: 'Multilingual Campus Accessibility & Portal Notice',
    category: 'Multilingual Campus Notice',
    description: 'English campus notice paired with native Hindi and Kannada script announcements.',
    languageHint: 'hi-IN',
    text: `### Campus Assistive Reading & Portal Notice

All students may access downloadable study packets from https://cdn.university.edu/library/notes or visit the Accessibility Dept. desk for exam accommodations.

नमस्ते! वॉक्सरीड में आपका स्वागत है। यह एक सहायक पठन प्रणाली है जो लिखित जानकारी को स्पष्ट और स्वाभाविक आवाज़ में पढ़कर सुनाती है। छात्र और शोधकर्ता अपनी गति के अनुसार किसी भी दस्तावेज़ को आसानी से सुन और समझ सकते हैं।

ನಮಸ್ಕಾರ! ವಾಕ್ಸ್‌ರೀಡ್‌ಗೆ ಸ್ವಾಗತ. ಇದು ಬರೆದ ಮಾಹಿತಿಯನ್ನು ಸ್ಪಷ್ಟವಾದ ಧ್ವನಿಯಲ್ಲಿ ಓದಿ ಹೇಳುವ ಸಹಾಯಕ ತಂತ್ರಜ್ಞಾನವಾಗಿದೆ. ವಿದ್ಯಾರ್ಥಿಗಳು ಮತ್ತು ಓದುಗರು ಪದಗಳ ಹೈಲೈಟ್‌ನೊಂದಿಗೆ ಸುಲಭವಾಗಿ ಪಠ್ಯವನ್ನು ಅನುಸರಿಸಬಹುದು.`,
  },
  {
    id: 'spanish-academic-abstract',
    chipLabel: 'Spanish Abstract',
    title: 'Arquitectura de Sistemas Distribuidos (Resumen Académico)',
    category: 'Spanish Academic Abstract',
    description: 'Spanish technical abstract ideal for testing auto-detect, translation, and summary.',
    languageHint: 'es-ES',
    text: `### Resumen Académico: Sistemas Distribuidos y Consistencia

Los sistemas distribuidos modernos utilizan replicación de datos para garantizar la disponibilidad continua incluso ante fallos parciales de red en 2026.

El almacenamiento en caché con políticas de desalojo inteligentes reduce significativamente la latencia para millones de usuarios concurrentes.

Los estudiantes deben entregar sus informes técnicos finales de arquitectura antes del próximo viernes y verificar las pruebas automatizadas antes del despliegue en producción.`,
  },
  {
    id: 'technical-academic',
    chipLabel: 'Distributed Systems Prose',
    title: 'Distributed Systems & Relational Storage Architecture',
    category: 'Technical & Academic',
    description: 'Dense academic prose with API, DBMS, SQL, e.g., i.e., and w.r.t. notation.',
    languageHint: 'en-US',
    text: `Modern cloud-native applications rely heavily on a well-structured DBMS to maintain transactional consistency across distributed nodes. When client services communicate with a backend API over HTTP or gRPC, latency budgets become tight, i.e., every millisecond spent in serialization or lock contention directly impacts tail response times. Engineers therefore evaluate query execution plans carefully w.r.t. index selectivity, memory footprint, and disk I/O throughput.

In relational workloads powered by SQL, isolating read-heavy analytical queries from write-intensive OLTP pipelines prevents resource starvation. For instance, teams frequently adopt connection pooling, prepared statements, and read replicas, e.g., routing reporting dashboards to follower nodes while reserving the primary instance for ACID transactions. Approx. 70% of production bottlenecks observed in Dept. of Computer Science benchmarks stem from unindexed joins rather than raw CPU saturation.`,
  },
];

export const ONBOARDING_SAMPLE_IDS = [
  'exam-timetable-stem',
  'multilingual-campus-notice',
  'spanish-academic-abstract',
];
