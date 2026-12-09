export const DEMO_PRESETS = [
  {
    id: 'technical-academic',
    title: 'Distributed Systems & Relational Storage Architecture',
    category: 'Technical & Academic',
    description: 'Dense academic prose with API, DBMS, SQL, e.g., i.e., and w.r.t. notation.',
    languageHint: 'en-US',
    text: `Modern cloud-native applications rely heavily on a well-structured DBMS to maintain transactional consistency across distributed nodes. When client services communicate with a backend API over HTTP or gRPC, latency budgets become tight, i.e., every millisecond spent in serialization or lock contention directly impacts tail response times. Engineers therefore evaluate query execution plans carefully w.r.t. index selectivity, memory footprint, and disk I/O throughput.

In relational workloads powered by SQL, isolating read-heavy analytical queries from write-intensive OLTP pipelines prevents resource starvation. For instance, teams frequently adopt connection pooling, prepared statements, and read replicas, e.g., routing reporting dashboards to follower nodes while reserving the primary instance for ACID transactions. Approx. 70% of production bottlenecks observed in Dept. of Computer Science benchmarks stem from unindexed joins rather than raw CPU saturation.

Furthermore, caching layers using LRU eviction policies and TTL invalidation must balance freshness vs. throughput. Whether deploying a REST API gateway or streaming telemetry into a time-series store, deterministic schema migrations and observability metrics—such as P99 latency, cache hit ratio, and dead-letter queue depth—ensure systems remain resilient under peak load.`,
  },
  {
    id: 'structured-schedule',
    title: 'University Timetable & Lab Comparison Matrix',
    category: 'Structured Schedule & Tables',
    description: 'Pipe-delimited and tab-separated rows/columns converted into spoken rows.',
    languageHint: 'en-IN',
    text: `Department of Computer Science — Weekly Lab & Lecture Schedule

| Day | Time | Subject | Room | Instructor |
| --- | --- | --- | --- | --- |
| Monday | 9:30 AM | Data Structures | Lab 204 | Dr. Ananya Rao |
| Tuesday | 11:00 AM | Database Management Systems | Hall B | Prof. Vikram Nair |
| Wednesday | 2:15 PM | Operating Systems | Lab 108 | Dr. Meera Iyer |
| Thursday | 10:00 AM | Computer Networks | Seminar 3 | Prof. Karthik Sen |

Module Assessment Weightage (Tab-Separated Comparison):

Component	Weightage	Duration	Format
Mid-Semester Exam	30%	90 Mins	Written & SQL Tracing
Lab Practicals	25%	Weekly	Live Implementation
Capstone Project	30%	4 Weeks	Team Demo & Report
Final Viva	15%	20 Mins	Oral Review`,
  },
  {
    id: 'web-notice',
    title: 'Campus Portal Notice & Release Guidelines',
    category: 'Web Notice & Markdown',
    description: 'Contains raw URLs, Markdown formatting (**, ###, backticks), and bullet lists.',
    languageHint: 'en-GB',
    text: `### Important Notice: Academic Portal Maintenance & API Migration

**Attention Students & Faculty:** The central examination portal at https://portal.university.edu/exams/2026 will undergo scheduled maintenance w.e.f. 15th December, 10:00 PM IST.

Please review the following action items before the maintenance window:
- Download your admit cards from https://cdn.university.edu/admit-cards/spring-term prior to Friday evening.
- Update your local SDK configuration by replacing \`BASE_URL\` with \`https://api.university.edu/v2/auth\`.
- Verify your submission status in the **Student Dashboard** (e.g., project synopsis, lab attendance, and fee receipts).
- For urgent queries, contact the Helpdesk Dept. via https://support.university.edu/tickets or check status updates at http://status.university.edu.

__Note:__ Offline PDF receipts remain valid during the downtime. Approx. 45 minutes of read-only sync delay may occur once services resume.`,
  },
  {
    id: 'multilingual-hindi-kannada',
    title: 'Multilingual Accessibility Sample (Hindi & Kannada)',
    category: 'Multilingual (HI / KN)',
    description: 'Native Devanagari (Hindi) and Kannada scripts for multilingual voice testing.',
    languageHint: 'hi-IN',
    text: `नमस्ते! वॉक्सरीड में आपका स्वागत है। यह एक सहायक पठन प्रणाली है जो लिखित जानकारी को स्पष्ट और स्वाभाविक आवाज़ में पढ़कर सुनाती है। छात्र, शोधकर्ता और दृष्टिबाधित पाठक अपनी गति के अनुसार किसी भी दस्तावेज़ को आसानी से सुन और समझ सकते हैं।

शिक्षा और तकनीक का सही उपयोग हर व्यक्ति तक ज्ञान को सुलभ बनाता है। नियमित अभ्यास, स्पष्ट उच्चारण और सही विराम के साथ पढ़ना सीखने की प्रक्रिया को अधिक प्रभावी बनाता है।

ನಮಸ್ಕಾರ! ವಾಕ್ಸ್‌ರೀಡ್‌ಗೆ ಸ್ವಾಗತ. ಇದು ಬರೆದ ಮಾಹಿತಿಯನ್ನು ಸ್ಪಷ್ಟವಾದ ಧ್ವನಿಯಲ್ಲಿ ಓದಿ ಹೇಳುವ ಸಹಾಯಕ ತಂತ್ರಜ್ಞಾನವಾಗಿದೆ. ವಿದ್ಯಾರ್ಥಿಗಳು ಮತ್ತು ಓದುಗರು ಪದಗಳ ಹೈಲೈಟ್‌ನೊಂದಿಗೆ ಸುಲಭವಾಗಿ ಪಠ್ಯವನ್ನು ಅನುಸರಿಸಬಹುದು.

ಜ್ಞಾನವು ಎಲ್ಲರಿಗೂ ಸುಲಭವಾಗಿ ಲಭ್ಯವಾಗಬೇಕು ಎಂಬುದು ನಮ್ಮ ಮುಖ್ಯ ಉದ್ದೇಶವಾಗಿದೆ. ಧ್ವನಿಯ ವೇಗ ಮತ್ತು ಪಠ್ಯದ ಗಾತ್ರವನ್ನು ನಿಮ್ಮ ಅಗತ್ಯಕ್ಕೆ ತಕ್ಕಂತೆ ಬದಲಾಯಿಸಿಕೊಳ್ಳಬಹುದು.`,
  },
];
