// Book list for Class 3, session 2026–27 (from the school's book list PDF).
// Chapters are not verified yet, so the teacher asks for the contents page.

export type Book = { subject: string; title: string; credit: string; cover: string; mark: string; badge: string };

export const CLASS3_BOOKS: Book[] = [
  { subject: 'English', title: 'New Horizons in English Course Book 3', credit: 'Oxford', cover: '#3445E6', mark: 'En', badge: 'Course book' },
  { subject: 'English', title: 'Pavilion English Grammar 3', credit: 'Ratna Sagar', cover: '#0E7C69', mark: 'Gr', badge: 'Grammar' },
  { subject: 'English', title: 'A Boy Called Bat', credit: 'Elana K. Arnold · reader', cover: '#9B4DFF', mark: 'Rd', badge: 'Story' },
  { subject: 'हिंदी', title: 'मधु मयूख 3', credit: 'Madhuban · text-cum workbook', cover: '#D63F7A', mark: 'हि', badge: 'Course book' },
  { subject: 'हिंदी', title: 'व्याकरण प्रतिभा 3', credit: 'Madhuban', cover: '#0E7C69', mark: 'व्या', badge: 'Grammar' },
  { subject: 'हिंदी', title: 'ताना बाना · Level 3', credit: 'Rising Sun · story books', cover: '#9B4DFF', mark: 'क', badge: 'To confirm' },
  { subject: 'Maths', title: 'Math Craft Plus 3', credit: 'Indiannica Learning', cover: '#FF6B2C', mark: '+−', badge: 'Course book' },
  { subject: 'Science', title: 'Pinnacle Emerging Science Part 3', credit: 'Pearson', cover: '#0E7C69', mark: 'Sc', badge: 'Course book' },
  { subject: 'ICT', title: 'Code Matrix 3', credit: 'KIPS', cover: '#3445E6', mark: '</>', badge: 'Course book' },
  { subject: 'Activity', title: 'Sharp Action Volume 3', credit: 'Go Sharpner', cover: '#D63F7A', mark: 'SA', badge: 'Programme' },
];

export const AVATAR_COLORS: [string, string][] = [
  ['#3445E6', 'Blue'],
  ['#FF6B2C', 'Orange'],
  ['#0E7C69', 'Green'],
  ['#9B4DFF', 'Purple'],
  ['#D63F7A', 'Pink'],
];

export const SCHOOLS = ['GD Goenka Public School', 'Epic Global School', 'LPS'];
