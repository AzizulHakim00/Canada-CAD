export const topics = [
  'Admissions', 'Funding', 'Study permits', 'Research openings',
  'AI & ML', 'Privacy', 'NLP', 'Electromagnetics', 'Public health',
  'Management', 'Research news', 'Campus life'
];

export const programs = [
  {
    id: 'alberta-cs', university: 'University of Alberta', city: 'Edmonton, AB',
    degree: 'Computing Science MSc · Thesis', deadline: '2026-12-15', deadlineBasis: 'Fall 2027 dates',
    summary: 'Supporting documents, including required English test results, are due January 15, 2027.',
    advisor: 'Nidhi Hegde', fit: 'Privacy and fairness in machine learning.',
    advisorUrl: 'https://www.amii.ca/people/nidhi-hegde',
    url: 'https://www.ualberta.ca/en/computing-science/graduate-studies/index.html',
    tags: ['AI & ML', 'Privacy']
  },
  {
    id: 'mcgill-cs', university: 'McGill University', city: 'Montréal, QC',
    degree: 'Computer Science MSc · Thesis', deadline: '2026-12-15', deadlineBasis: 'Published annual Fall deadline',
    summary: 'December 15 is the published international deadline. Confirm the intake dates in the application portal.',
    advisor: 'Jackie Chi Kit Cheung', fit: 'Natural language processing, summarization and hallucination factuality.',
    advisorUrl: 'https://www.cs.mcgill.ca/~jcheung/',
    url: 'https://www.mcgill.ca/gradapplicants/program/computer-science-msc',
    tags: ['AI & ML', 'NLP']
  },
  {
    id: 'manitoba-ece', university: 'University of Manitoba', city: 'Winnipeg, MB',
    degree: 'Electrical and Computer Engineering MSc · Thesis', deadline: '2027-01-15',
    deadlineBasis: 'Published annual Fall deadline',
    summary: 'International applicants need tentative acceptance from a faculty advisor before applying.',
    advisor: 'Puyan Mojabi', fit: 'Electromagnetic inverse problems and metasurface design.',
    advisorUrl: 'https://www.umanitoba.ca/engineering/faculty-staff/electrical-and-computer-engineering-faculty-and-staff/puyan-mojabi',
    url: 'https://umanitoba.ca/graduate-studies/admissions/programs-of-study/electrical-and-computer-engineering-msc-meng',
    tags: ['Electromagnetics']
  },
  {
    id: 'sfu-cs', university: 'Simon Fraser University', city: 'Burnaby, BC',
    degree: 'Computing Science MSc · Thesis', deadline: '2027-01-19', deadlineBasis: 'Fall 2027 dates',
    summary: 'The school publishes financial support information for funded thesis students.',
    tuition: 'CAD 2,192.57 per four-month full-time research term (2026–27 reference rate).',
    tuitionUrl: 'https://www.sfu.ca/students/financial-aid/plan/typical-costs/',
    fundingUrl: 'https://www.sfu.ca/fas/computing/current-students/graduates/financial-support-scholarships.html',
    url: 'https://www.sfu.ca/content/sfu/fas/study/future-graduates/apply/computing-science.html',
    tags: ['AI & ML', 'NLP', 'Funding']
  },
  {
    id: 'waterloo-ece', university: 'University of Waterloo', city: 'Waterloo, ON',
    degree: 'Electrical and Computer Engineering MASc · Thesis', deadline: '2027-02-01',
    deadlineBasis: 'Published annual September deadline',
    summary: 'Waterloo publishes separate international tuition schedules by academic term.',
    advisor: 'Omar Ramahi', fit: 'Radiating systems and computational electromagnetics.',
    advisorUrl: 'https://uwaterloo.ca/electrical-computer-engineering/contacts/omar-ramahi',
    tuitionUrl: 'https://uwaterloo.ca/finance/tuition-fee-schedules-international-students',
    fundingUrl: 'https://uwaterloo.ca/electrical-computer-engineering/graduate-studies/future-students/programs',
    url: 'https://uwaterloo.ca/future-graduate-students/programs/by-faculty/engineering/electrical-and-computer-engineering-master-applied-science',
    tags: ['Electromagnetics', 'Funding']
  },
  {
    id: 'ubc-cs', university: 'University of British Columbia', city: 'Vancouver, BC',
    degree: 'Computer Science MSc', deadline: '2026-12-15', deadlineBasis: 'Fall 2027 dates',
    summary: 'International applicants have separate deadlines for transcripts (December 16, 2026) and references (January 15, 2027).',
    url: 'https://www.grad.ubc.ca/prospective-students/graduate-degree-programs/master-of-science-computer-science',
    tags: ['AI & ML']
  },
  {
    id: 'dalhousie-cs', university: 'Dalhousie University', city: 'Halifax, NS',
    degree: 'Computer Science MCSc · Thesis', deadline: '2027-04-01',
    deadlineBasis: 'Published annual September deadline',
    summary: 'The department also lists January 16 for harmonized scholarship applications. Check award eligibility and admission deadlines separately.',
    url: 'https://www.dal.ca/study/program-sites/computer-science/program-details/master-program0.html',
    tags: ['AI & ML', 'Funding']
  },
  {
    id: 'calgary-ece', university: 'University of Calgary', city: 'Calgary, AB',
    degree: 'Electrical and Computer Engineering MSc · Thesis', deadline: '2027-01-31',
    deadlineBasis: 'Published annual September deadline',
    summary: 'The university publishes thesis and research specialization options, along with supervisor and application requirements.',
    url: 'https://grad.ucalgary.ca/future-students/graduate/discover-opportunities/explore-programs/electrical-and-computer-engineering-msc-thesis?page=1',
    tags: ['Electromagnetics', 'AI & ML']
  },
  {
    id: 'saskatchewan-mph', university: 'University of Saskatchewan', city: 'Saskatoon, SK',
    degree: 'Master of Public Health', deadline: '2027-02-01', deadlineBasis: 'Fall 2027 international date',
    summary: 'International applicants should complete their application and have their references uploaded before the published deadline.',
    url: 'https://grad.usask.ca/programs/public-health.php',
    tags: ['Public health']
  },
  {
    id: 'waterloo-health', university: 'University of Waterloo', city: 'Waterloo, ON',
    degree: 'Public Health Sciences MSc · Thesis', deadline: '2027-02-01',
    deadlineBasis: 'Published annual September deadline',
    summary: 'A research master’s in public health sciences. Review the program’s specific guidance for international applicants.',
    url: 'https://uwaterloo.ca/future-graduate-students/programs/by-faculty/health/public-health-sciences-master-science-msc',
    tags: ['Public health']
  },
  {
    id: 'concordia-management', university: 'Concordia University', city: 'Montréal, QC',
    degree: 'Management MSc', deadline: '2027-02-01', deadlineBasis: 'Published annual Fall deadline',
    summary: 'The John Molson School of Business reviews applications on a rolling basis until its published deadline.',
    url: 'https://www.concordia.ca/jmsb/programs/graduate/msc-management/admissions/application-process.html',
    tags: ['Management']
  }
];

export const notices = [
  {
    source: 'UBC News', sourceId: 'ubc', tag: 'Research news', published: '2026-12-04T14:55:00.000Z',
    title: 'UBC researchers receive the VinFuture Grand Prize for ocean research',
    body: 'UBC reports that three researchers were recognized for work linking ocean biodiversity, fisheries, climate change, and human well-being.',
    url: 'https://news.ubc.ca/2026/12/three-ubc-researchers-win-prestigious-vinfuture-grand-prize-for-ocean-research/'
  },
  {
    source: 'IRCC', sourceId: 'ircc', tag: 'Study permits', published: '2026-12-01T12:00:00.000Z',
    title: 'IRCC publishes its 2027 international student allocations',
    body: 'The notice explains provincial and territorial allocations under the international student cap. Read the official notice for the details relevant to your application.',
    url: 'https://www.canada.ca/en/immigration-refugees-citizenship/news/notices/2027-provincial-territorial-allocations-international-student-cap.html'
  },
  {
    source: 'EduCanada', sourceId: 'educanada', tag: 'Funding', published: '2026-11-17T12:00:00.000Z',
    title: 'EduCanada announces the 2027 Canada–China Scholars’ Exchange Program',
    body: 'The announcement is for the Canada–China exchange. The source explains which applicants are eligible and how to apply.',
    url: 'https://www.educanada.ca/scholarships-bourses/news-nouvelles/2026/2026-11-17.aspx?lang=eng'
  },
  {
    source: 'University of Alberta', tag: 'Admissions', published: '2026-10-15T12:00:00.000Z',
    title: 'University of Alberta publishes Fall 2027 Computing Science dates',
    body: 'The MSc thesis application closes December 15, 2026. Supporting documents are due January 15, 2027.',
    url: programs[0].url
  },
  {
    source: 'Simon Fraser University', tag: 'Admissions', published: '2026-10-01T12:00:00.000Z',
    title: 'SFU Fall 2027 Computing Science applications open',
    body: 'The university lists January 19, 2027 as the Fall 2027 application deadline for the thesis MSc.',
    url: programs[3].url
  }
];
