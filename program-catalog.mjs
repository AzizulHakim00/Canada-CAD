export const catalogPrograms = [
  ['toronto-cs', 'University of Toronto', 'Toronto, ON', 'Computer Science MSc', 'https://www.sgs.utoronto.ca/programs/computer-science/', ['AI & ML']],
  ['waterloo-cs', 'University of Waterloo', 'Waterloo, ON', 'Computer Science MMath', 'https://uwaterloo.ca/future-graduate-students/programs/by-faculty/math/computer-science-master-math-mmath', ['AI & ML', 'Privacy']],
  ['uvic-cs', 'University of Victoria', 'Victoria, BC', 'Computer Science MSc', 'https://www.uvic.ca/graduate/programs/graduate-programs/pages/computer-science.php', ['AI & ML']],
  ['ottawa-cs', 'University of Ottawa', 'Ottawa, ON', 'Master of Computer Science', 'https://catalogue.uottawa.ca/en/graduate/master-computer-science/', ['AI & ML', 'Privacy']],
  ['unb-cs', 'University of New Brunswick', 'Fredericton, NB', 'Master of Computer Science', 'https://www.unb.ca/fredericton/cs/grad/admission.html', ['AI & ML']],
  ['upei-mcs', 'University of Prince Edward Island', 'Charlottetown, PE', 'Mathematical and Computational Sciences MSc', 'https://www.upei.ca/programs/master-science-mathematical-and-computational-sciences', ['AI & ML']],
  ['memorial-cs', 'Memorial University of Newfoundland', 'St. John’s, NL', 'Computer Science MSc', 'https://www.mun.ca/computerscience/graduate-students/info-for-applicants/', ['AI & ML']],
  ['yukon-environment', 'Yukon University', 'Whitehorse, YT', 'Northern Environmental and Conservation Sciences', 'https://www.yukonu.ca/programs/northern-environmental-and-conservation-sciences', [], 'Undergraduate']
].map(([id, university, city, degree, url, tags, level = 'Master’s']) => ({
  id, university, city, degree, url, tags, level, deadline: null
}));
