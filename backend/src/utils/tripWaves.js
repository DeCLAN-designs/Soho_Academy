const TRIP_WAVES = Object.freeze({
  Morning: [
    { wave: 1, gradeLabel: "Grades 6–9", minGrade: 6, maxGrade: 9, departureTime: "05:00:00" },
    { wave: 2, gradeLabel: "Grades 3–5", minGrade: 3, maxGrade: 5, departureTime: "06:00:00" },
    { wave: 3, gradeLabel: "Playgroup–Grade 2", minGrade: 1, maxGrade: 2, departureTime: "07:00:00" },
  ],
  Evening: [
    { wave: 1, gradeLabel: "Playgroup–Grade 2", minGrade: 1, maxGrade: 2, departureTime: "15:00:00" },
    { wave: 2, gradeLabel: "Grades 3–5", minGrade: 3, maxGrade: 5, departureTime: "16:00:00" },
    { wave: 3, gradeLabel: "Grades 6–9", minGrade: 6, maxGrade: 9, departureTime: "17:00:00" },
  ],
});

const getTripWaveForGrade = (grade, period = "Evening") => {
  const normalizedGrade = String(grade ?? "").trim().toLowerCase();
  let gradeBand;
  if (["playgroup", "pp1", "pp2"].includes(normalizedGrade)) {
    gradeBand = 1;
  } else {
    const match = normalizedGrade.match(/\d+/);
    const gradeNumber = match ? Number(match[0]) : null;
    if (gradeNumber !== null && gradeNumber <= 2) gradeBand = 1;
    else if (gradeNumber !== null && gradeNumber <= 5) gradeBand = 2;
    else gradeBand = 3;
  }

  if (period === "Morning") return gradeBand === 1 ? 3 : gradeBand === 3 ? 1 : 2;
  return gradeBand;
};

const getTripWaveForDeparture = (period, departureDate) => {
  const departureHour = new Date(departureDate).getHours();
  const wave = TRIP_WAVES[period]?.find(
    ({ departureTime }) => Number(departureTime.slice(0, 2)) === departureHour,
  );

  return wave?.wave || 1;
};

module.exports = { TRIP_WAVES, getTripWaveForGrade, getTripWaveForDeparture };
