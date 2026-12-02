import { interestLabel } from '../../domain/interest-label';
import { activityStatistics } from './interest-statistics';

type Activity = typeof activityStatistics[number];
const byLabel = new Map<string, Activity>();
for (const activity of activityStatistics) {
  for (const label of activity.labels) byLabel.set(interestLabel(label).toLowerCase(), activity);
}

// Build the cohort's activity mix before applying survey distributions.
// Each covered person contributes a total weight of one across distinct activities.
export function interestBenchmark(people: { interests: { value: string }[] }[]) {
  const weights = new Map<Activity, number>();
  let covered = 0;
  for (const person of people) {
    const activities = new Set<Activity>();
    for (const interest of person.interests) {
      const activity = byLabel.get(interestLabel(interest.value).toLowerCase());
      if (activity) activities.add(activity);
    }
    if (activities.size === 0) continue;
    covered++;
    for (const activity of activities) {
      weights.set(activity, (weights.get(activity) ?? 0) + 1 / activities.size);
    }
  }
  function distribution(dimension: 'sex' | 'age', labels: string[]) {
    if (!covered) return [];
    const percentages = labels.map(() => 0);
    for (const [activity, weight] of weights) {
      const counts = activity[dimension];
      const total = counts.reduce((sum, count) => sum + count, 0);
      counts.forEach((count, index) => {
        percentages[index] += 100 * (weight / covered) * (count / total);
      });
    }
    return labels.map((label, index) => ({ label, percent: Math.round(percentages[index]) }));
  }
  return {
    covered,
    activities: [...weights.keys()].map(activity => activity.labels[0]).sort(),
    sex: distribution('sex', ['女性', '男性']),
    age: distribution('age', ['10代', '20代', '30代', '40代', '50代', '60代以上']),
  };
}
