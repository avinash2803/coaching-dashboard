import Student from "../models/student.js";

export const ATTENDANCE_MONTHS = [
    "June", "July", "August", "September",
    "October", "November", "December", "January",
    "February", "March", "April", "May"
];

// Approved batch capacities by academic year.
const BATCH_CAPACITY = {
    "2025-26": 100,
    "2026-27": 125
};

const ACADEMIC_MONTH_INDEX = {
    June: 5,
    July: 6,
    August: 7,
    September: 8,
    October: 9,
    November: 10,
    December: 11,
    January: 0,
    February: 1,
    March: 2,
    April: 3,
    May: 4
};

function percentage(presentDays, maximumDays) {
    return maximumDays > 0
        ? Number(((presentDays / maximumDays) * 100).toFixed(1))
        : null;
}

function parseAdmissionDate(value) {
    if (!value) return null;
    if (value instanceof Date) {
        return Number.isNaN(value.getTime()) ? null : value;
    }

    const raw = String(value).trim();
    if (!raw) return null;

    // DD-MM-YYYY or DD/MM/YYYY
    const dmyMatch = raw.match(/^(\d{1,2})[-/](\d{1,2})[-/](\d{4})$/);
    if (dmyMatch) {
        const day = Number(dmyMatch[1]);
        const month = Number(dmyMatch[2]);
        const yearNum = Number(dmyMatch[3]);
        const d = new Date(yearNum, month - 1, day);
        if (
            d.getFullYear() === yearNum &&
            d.getMonth() === month - 1 &&
            d.getDate() === day
        ) {
            return d;
        }
        return null;
    }

    // YYYY-MM-DD or YYYY/MM/DD
    const ymdMatch = raw.match(/^(\d{4})[-/](\d{1,2})[-/](\d{1,2})$/);
    if (ymdMatch) {
        const yearNum = Number(ymdMatch[1]);
        const month = Number(ymdMatch[2]);
        const day = Number(ymdMatch[3]);
        const d = new Date(yearNum, month - 1, day);
        if (
            d.getFullYear() === yearNum &&
            d.getMonth() === month - 1 &&
            d.getDate() === day
        ) {
            return d;
        }
        return null;
    }

    // ISO date string or other standard Date-parseable format
    const parsed = new Date(raw);
    return Number.isNaN(parsed.getTime()) ? null : parsed;
}

function isMonthBeforeAdmission(admissionDate, academicYear, monthName) {
    const parsed = parseAdmissionDate(admissionDate);
    if (!parsed) return false;

    const monthIndex = ACADEMIC_MONTH_INDEX[monthName];
    if (monthIndex === undefined || !academicYear) return false;

    const yearMatch = String(academicYear).trim().match(/^(\d{4})/);
    if (!yearMatch) return false;

    const startYear = Number(yearMatch[1]);
    const targetYear = monthIndex >= 5 ? startYear : startYear + 1;
    const admYear = parsed.getFullYear();
    const admMonth = parsed.getMonth();

    return (
        targetYear < admYear ||
        (targetYear === admYear && monthIndex < admMonth)
    );
}

/**
 * The single source of truth for attendance calculations.
 * `year` may be a specific academic year or "all".
 */
export async function calculateAttendanceForYear(year = "all", projectFilter = {}) {
    const filter = {
        ...projectFilter,
        status: "Active",
        course: { $in: [/^CGPSC$/i, /^VYAPAM$/i] }
    };

    if (year && String(year).toLowerCase() !== "all") {
        filter.year = year;
    }

    const students = await Student.find(filter)
        .select("course year attendance admissionDate")
        .lean();

    const batches = {};

    for (const courseName of ["CGPSC", "VYAPAM"]) {
        const courseStudents = students.filter(
            student => String(student.course || "").trim().toUpperCase() === courseName
        );

        let totalPresentDays = 0;
        let totalMaximumDays = 0;
        const monthlyAttendance = {};

        for (const month of ATTENDANCE_MONTHS) {
            const studentsByYear = {};

            for (const student of courseStudents) {
                const attendance = student.attendance?.[month];
                if (!attendance || typeof attendance !== "object") continue;

                const rawWorkingDays = Number(attendance.total);
                const workingDays = Number.isFinite(rawWorkingDays) && rawWorkingDays > 0
                    ? rawWorkingDays
                    : 0;

                if (workingDays <= 0) continue;

                const studentYear = student.year || year || "unknown";

                if (isMonthBeforeAdmission(student.admissionDate, studentYear, month)) {
                    continue;
                }

                const rawPresent = Number(attendance.present);
                const validPresent = Number.isFinite(rawPresent) && rawPresent > 0
                    ? Math.min(rawPresent, workingDays)
                    : 0;

                if (!studentsByYear[studentYear]) {
                    studentsByYear[studentYear] = {
                        workingDays,
                        presentDays: 0
                    };
                } else {
                    studentsByYear[studentYear].workingDays = Math.max(
                        studentsByYear[studentYear].workingDays,
                        workingDays
                    );
                }

                studentsByYear[studentYear].presentDays += validPresent;
            }

            let monthlyPresentDays = 0;
            let monthlyMaximumDays = 0;

            for (const [studentYear, data] of Object.entries(studentsByYear)) {
                const capacity = BATCH_CAPACITY[studentYear] || 125;

                monthlyPresentDays += data.presentDays;
                monthlyMaximumDays += data.workingDays * capacity;
            }

            monthlyAttendance[month] = percentage(
                monthlyPresentDays,
                monthlyMaximumDays
            );

            // Months without uploaded attendance do not affect the overall rate.
            if (monthlyMaximumDays > 0) {
                totalPresentDays += monthlyPresentDays;
                totalMaximumDays += monthlyMaximumDays;
            }
        }

        batches[courseName] = {
            totalPresentDays,
            totalMaximumDays,
            average: percentage(totalPresentDays, totalMaximumDays),
            monthlyAttendance,
            // Chart.js can show null as a gap for months with no uploaded data.
            monthlyAverage: ATTENDANCE_MONTHS.map(
                month => monthlyAttendance[month]
            )
        };
    }

    const totalPresentDays =
        batches.CGPSC.totalPresentDays + batches.VYAPAM.totalPresentDays;
    const totalMaximumDays =
        batches.CGPSC.totalMaximumDays + batches.VYAPAM.totalMaximumDays;

    return {
        year,
        months: ATTENDANCE_MONTHS,
        batches,
        totalPresentDays,
        totalMaximumDays,
        overallAverage: percentage(totalPresentDays, totalMaximumDays)
    };
}
