export type GradeBand = { minimumPercent: number; grade: string; points: number; passed?: boolean | null };
export type CourseResult = { code: string; credits: number; score: number; maximum: number; complete: boolean };

export function validateGradeBands(bands: GradeBand[]): void {
  if (!bands.length || bands.some(band => !Number.isFinite(band.minimumPercent) || band.minimumPercent < 0 || band.minimumPercent > 100 || !band.grade.trim() || !Number.isFinite(band.points) || band.points < 0 || band.points > 10)) {
    throw new Error('Invalid grade bands');
  }
  const minimums = bands.map(band => band.minimumPercent);
  if (!minimums.includes(0) || new Set(minimums).size !== minimums.length) throw new Error('Grade bands must have unique thresholds and include zero');
}

export function calculateTerm(courses: CourseResult[], bands: GradeBand[]) {
  validateGradeBands(bands);
  if (!courses.length || courses.some(course => !course.complete || !Number.isFinite(course.score) || !Number.isFinite(course.maximum) || course.maximum <= 0 || course.score < 0 || course.score > course.maximum || !Number.isFinite(course.credits) || course.credits < 0)) {
    return { complete: false as const, sgpa: null, courses: [] };
  }
  const sorted = [...bands].sort((a, b) => b.minimumPercent - a.minimumPercent);
  const graded = courses.map(course => {
    const percent = course.score * 100 / course.maximum;
    const band = sorted.find(item => percent >= item.minimumPercent)!;
    return { ...course, percent, grade: band.grade, points: band.points, passed: band.passed ?? null };
  });
  const totalCredits = graded.reduce((total, course) => total + course.credits, 0);
  const weightedPoints = graded.reduce((total, course) => total + course.credits * course.points, 0);
  if (!totalCredits) return { complete: false as const, sgpa: null, courses: graded };
  return { complete: true as const, sgpa: Math.round(weightedPoints / totalCredits * 100) / 100, totalCredits, weightedPoints, courses: graded };
}

export function calculateCumulative(terms: Array<ReturnType<typeof calculateTerm>>) {
  if (!terms.length || terms.some(term => !term.complete)) return null;
  const completeTerms = terms.filter(term => term.complete);
  const credits = completeTerms.reduce((sum, term) => sum + term.totalCredits, 0);
  return credits ? Math.round(completeTerms.reduce((sum, term) => sum + term.weightedPoints, 0) / credits * 100) / 100 : null;
}
