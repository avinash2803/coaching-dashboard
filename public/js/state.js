// state.js
const STORAGE_KEY = 'students_app_v2';

let students = [];

// load saved data safely
const saved = localStorage.getItem(STORAGE_KEY);
if (saved) {
  try {
    const parsed = JSON.parse(saved);
    if (Array.isArray(parsed)) {
      students.length = 0;
      parsed.forEach(s => students.push(s));
    }
  } catch (e) {}
}

function saveData() {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(students));
  } catch (e) {}
}

// expose globally
window.students = students;
window.saveData = saveData;
