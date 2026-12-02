import { describe, expect, it } from 'vitest';
import { interestBenchmark } from '../src/server/live/interest-benchmark';

import { matchedAudienceFixture } from './fixtures/matched-audience';

const person = (...values: string[]) => ({ interests: values.map(value => ({value})) });

describe('saved interest benchmark', () => {
  it('uses participant counts, with aliases and unrelated labels counted only once per person', () => {
    const result = interestBenchmark([person('photography', '写真', '犬好き'), person('unmapped')]);
    expect(result.covered).toBe(1);
    expect(result.activities).toEqual(['写真撮影']);
    expect(result.sex.map(row => row.percent)).toEqual([58, 42]);
    expect(result.age.map(row => row.percent)).toEqual([10, 15, 18, 20, 16, 21]);
  });
  it('gives each covered person equal weight even with multiple hobbies', () => {
    const mixed = interestBenchmark([person('写真','料理'),person('料理'),person('')]);
    const sameMix = interestBenchmark([person('写真'),person('料理'),person('料理'),person('料理')]);
    expect(mixed.covered).toBe(2);
    expect(mixed.sex).toEqual(sameMix.sex);
    expect(mixed.age).toEqual(sameMix.age);
  });
  it('uses only the interests in the selected report cohort', () => {
    const report = matchedAudienceFixture().report!;
    expect(report.interestBenchmark?.covered).toBe(164);
    expect(report.matchedAudience?.interestBenchmark?.covered).toBe(24);
    expect(report.cohorts?.comments.interestBenchmark?.covered).toBe(6);
    expect(report.cohorts?.likes.interestBenchmark?.covered).toBe(164);
    expect(report.gender['女性']).toBe(2);
  });
  it('provides no distribution for an empty or unmatched selection', () => {
    for(const people of [[], [person('スポーツ観戦が好きか不明','その他')]]) {
      expect(interestBenchmark(people)).toEqual({covered:0,activities:[],sex:[],age:[]});
    }
  });
});
