import { Configuration, Language, Phrase, Tag } from "../types/common"
import {
  howTheQuizIsGoingSoFar,
  makeQuiz,
  prepareTrial,
  saveTrial,
  setConfiguration,
} from "./database"
import { lastN, sameDate } from "./general"

export type TimeAndOutcome = [Date, Outcome]

export type TrialTimes = {
  // whether this question-answer pair is marked as complete -- no longer something one might be quizzed on
  done: boolean
  // times for next trials; the gaps between these are used to suggest the next gap
  times: TimeAndOutcome[]
  // the next time this pair will be eligible material for a quiz
  nextTime: Date
}

// the record of success for one phrase
export type Trial = {
  phraseId: number
  phraseTrials?: TrialTimes
  glossTrials?: TrialTimes
}

// information required to set up a flashcard
export type PreparedTrial = {
  trial: Trial
  phrase: Phrase
  language: Language
  tags: Tag[]
}

export type QuizSignature = {
  // time the quiz began; used to determine whether we need to start a new quiz and,
  // upon restarting the quiz, which phrases have already been seen
  startTime: Date
  // phrase ids and their trial order
  phrases: number[]
  // what is the thing being tested?
  phrasesAreQuestionsAndGlossesAreAnswers: boolean
  // which flashcard to show next
  index: number
}

export type Outcome =
  | "first" // for recording the time of the first exposure
  | "again"
  | "tomorrow"
  | "bad"
  | "ok"
  | "good"
  | "done"

export type NonInitialOutcome = Exclude<Outcome, "first">

// useful for layout in various places
export const OUTCOME_ORDER: NonInitialOutcome[] = [
  "again",
  "tomorrow",
  "bad",
  "ok",
  "good",
  "done",
]

export type IntervalsForOutcomes = Array<[NonInitialOutcome, number]>

// a summary of how the quiz is going
export type Summary = {
  new: number
  old: number
  remaining: number
  outcomes: NonInitialOutcome[]
}

const oneSecond = 1000
const oneMinute = oneSecond * 60
const oneHour = oneMinute * 60
const oneDay = oneHour * 24 // the milliseconds in one day
const oneWeek = oneDay * 7
const oneMonth = oneDay * 31
const maximumBadInterval = oneMonth * 1.5
// interval at which point we start adding some randomness so phrases from the same citation aren't bunched up
const scatterThreshold = oneDay * 3

export function describeTimeInterval(
  interval: number,
  abbreviate: boolean = false,
): string {
  let unit,
    amount,
    decimals = false
  if (interval >= oneMonth) {
    unit = abbreviate ? "mo" : "month"
    amount = interval / oneMonth
    decimals = true
  } else if (interval >= oneWeek) {
    unit = abbreviate ? "wk" : "week"
    amount = interval / oneWeek
    decimals = true
  } else if (interval >= oneDay) {
    unit = abbreviate ? "d" : "day"
    amount = interval / oneDay
  } else if (interval >= oneHour) {
    unit = abbreviate ? "h" : "hour"
    amount = interval / oneHour
  } else if (interval >= oneMinute) {
    unit = abbreviate ? "m" : "minute"
    amount = interval / oneMinute
  } else {
    unit = abbreviate ? "s" : "second"
    amount = interval / oneSecond
  }
  amount = decimals ? Math.round(amount * 10) / 10 : Math.round(amount)
  if (!(abbreviate || amount === 1.0)) unit += "s"
  return abbreviate ? `${amount}${unit}` : `${amount} ${unit}`
}

export const MAX_NEW_PHRASES_PER_QUIZ = 10
export const DEFAULT_AUTO_GRADUATE_COUNT = 5

// seeded random number generator for spacing out trials
function rando(trial: Trial, quizzingOnLemmas: boolean) {
  const tt = quizzingOnLemmas ? trial.phraseTrials : trial.glossTrials
  let seed = trial.phraseId + (tt ? tt.nextTime.getTime() : 0)
  return () => {
    let t = (seed += 0x6d2b79f5)
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

// a controller that manages the daily quizzes
// its methods are asynchronous because they always persist state to the database
export class DailyQuiz {
  private config: Configuration
  private now: Date
  constructor(config: Configuration) {
    this.now = new Date()
    this.config = config
  }
  // is there nothing to quiz on?
  empty(quizzingOnLemmas: boolean): boolean {
    const phrases = this.config[this.quizKey(quizzingOnLemmas)]?.phrases
    return phrases === undefined || phrases.length === 0
  }
  // obtains the currently live lemma quiz, constructing it as necessary
  async quiz(quizzingOnLemmas: boolean): Promise<QuizSignature> {
    const quizType = this.quizKey(quizzingOnLemmas)
    if (
      !(
        this.config[quizType] &&
        sameDate(this.now, this.config[quizType].startTime)
      )
    ) {
      this.config[quizType] = await makeQuiz(
        this.config.newPhrases ?? MAX_NEW_PHRASES_PER_QUIZ,
        quizzingOnLemmas,
      )
      void (await setConfiguration(this.config))
    }
    return this.config[quizType]
  }
  // add a phrase to the end of the current quiz of the specified type
  async addToQuiz(
    phraseId: number,
    quizzingOnLemmas: boolean,
    q?: QuizSignature,
  ) {
    if (!q) q = await this.quiz(quizzingOnLemmas)
    if (await this.inQuiz(phraseId, quizzingOnLemmas, q)) return
    q.phrases.push(phraseId)
    void (await setConfiguration(this.config))
  }
  // checks to see whether the given phrase is in the current quiz of the specified type
  async inQuiz(
    phraseId: number,
    quizzingOnLemmas: boolean,
    q?: QuizSignature,
  ): Promise<boolean> {
    if (!q) q = await this.quiz(quizzingOnLemmas)
    return q.phrases.includes(phraseId)
  }
  // replace the current quiz signature of quizzingOnLemmas type in the configuration
  async newQuiz(quizzingOnLemmas: boolean): Promise<void> {
    this.config[this.quizKey(quizzingOnLemmas)] = await makeQuiz(
      this.config.newPhrases ?? MAX_NEW_PHRASES_PER_QUIZ,
      quizzingOnLemmas,
    )
    void (await setConfiguration(this.config))
  }
  async nextCard(quizzingOnLemmas: boolean): Promise<PreparedTrial | null> {
    const quiz = await this.quiz(quizzingOnLemmas)
    if (quiz.index === quiz.phrases.length) return null
    const phraseId = quiz.phrases[quiz.index]
    return await prepareTrial(phraseId)
  }
  // get information about how the quiz is going so far
  async summary(quizzingOnLemmas: boolean): Promise<Summary> {
    const q = await this.quiz(quizzingOnLemmas)
    return await howTheQuizIsGoingSoFar(
      q.phrases,
      q.startTime,
      quizzingOnLemmas,
    )
  }
  // calculate the time options for a card based on its past trials
  intervalsForOutcomes(
    trial: Trial,
    quizzingOnLemmas: boolean,
  ): IntervalsForOutcomes {
    let tomorrow = new Date(this.now.getTime() + oneDay)
    tomorrow = new Date(
      tomorrow.getFullYear(),
      tomorrow.getMonth(),
      tomorrow.getDate(),
      1,
      0,
      0,
      0,
    )
    const rv: IntervalsForOutcomes = [
      ["again", 5 * oneMinute],
      ["tomorrow", tomorrow.getTime() - this.now.getTime()],
    ]
    let previous = trial[this.trialsKey(quizzingOnLemmas)]?.times.map(
      (n) => n[0],
    )
    const rand = rando(trial, quizzingOnLemmas)
    let interval: number
    if (previous?.length) {
      previous = lastN(previous, 4)
      let [[t0], ...rest] = previous.map((n, i) => [n, i] as [Date, number]) // eslint-disable-line prefer-const
      if (rest.length) {
        let sum = 0,
          denominator = 0
        for (const [t, i] of rest) {
          // each interval has half the weight in the weighted average of the one before
          const weight = 2 ** i
          sum += (t.getTime() - t0.getTime()) * weight
          denominator += weight
          t0 = t
        }
        interval = sum / denominator
        if (interval > maximumBadInterval) interval = maximumBadInterval
      }
    }
    interval ??= oneDay
    if (interval < oneDay) interval = oneDay
    // ratios borrowed by approximating what Anki seems to do
    const scalingFactor = this.config.quizScalingFactor ?? 1.0
    const bad = this.truncateToDay(interval)
    let ok = this.truncateToDay(bad * (1 + 1.22 * scalingFactor))
    if (ok >= scatterThreshold) {
      ok = this.addJitter(ok, rand)
    }
    while (ok <= bad) ok += oneDay
    let good = this.truncateToDay(ok * (1 + 0.3 * scalingFactor))
    if (good >= scatterThreshold) {
      good = this.addJitter(good, rand)
    }
    while (good <= ok) good += oneDay
    let done = this.truncateToDay(good * (1 + 0.1 * scalingFactor))
    while (done <= good) done += oneDay
    rv.push(["bad", bad])
    rv.push(["ok", ok])
    rv.push(["good", good])
    rv.push(["done", done])
    return rv
  }
  // adds proportional randomness (±8%, at least ±1 day) to keep phrases from bunching together
  private addJitter(interval: number, rand: () => number): number {
    const days = Math.round(interval / oneDay)
    const fuzzRange = Math.max(1, Math.round(days * 0.08))
    let jitter = Math.floor(rand() * (2 * fuzzRange + 1)) - fuzzRange
    if (jitter < 0) jitter = Math.round(jitter / 2) // we shorten intervals less than we lengthen them
    return this.truncateToDay(interval + jitter * oneDay)
  }
  // returns an interval that, when added to this.now, puts you at the beginning of the appropriate day
  private truncateToDay(interval: number): number {
    const t = new Date(this.now.getTime() + interval)
    t.setHours(0, 0, 0, 0)
    return t.getTime() - this.now.getTime()
  }
  // records the outcome of the most recent trial and returns the next card to display and the intervals for its buttons, if any
  async recordTrial(
    t: Trial,
    interval: number,
    outcome: Outcome,
    autoGraduateCount: number, // set to 0 to disable autograduation
    quizzingOnLemmas: boolean,
  ): Promise<{
    card: PreparedTrial
    intervals: IntervalsForOutcomes
    graduated: boolean
  } | null> {
    const now = new Date()
    const time = new Date(now.getTime() + interval)
    const signature = this.config[this.quizKey(quizzingOnLemmas)]
    const tk = this.trialsKey(quizzingOnLemmas)
    const trialTimes: TrialTimes = t[tk] ?? {
      done: false,
      nextTime: time,
      times: [],
    }
    let graduated = false
    t[tk] = trialTimes
    if (trialTimes.times.length === 0) {
      trialTimes.times.push([new Date(now.getTime() - 1), "first"]) // record a starting time from which to measure first interval
    }
    trialTimes.times.push([now, outcome]) // record the actual evaluation time and outcome
    trialTimes.nextTime = time
    if (outcome === "again") {
      // move phrase to end of queue
      signature?.phrases.splice(signature.index, 1)
      signature?.phrases.push(t.phraseId)
    } else {
      if (
        outcome === "done" ||
        (autoGraduateCount &&
          countDone(trialTimes.times.map(([_default, o]) => o)) >=
          autoGraduateCount)
      ) {
        graduated = true
        trialTimes.done = true
      }

      if (signature) signature.index++
    }
    void (await saveTrial(t))
    void (await setConfiguration(this.config))
    const card = await this.nextCard(quizzingOnLemmas)
    if (card == null) return null
    return {
      card,
      graduated,
      intervals: this.intervalsForOutcomes(card.trial, quizzingOnLemmas),
    }
  }
  // for a given card, returns the sequence of outcomes for the quiz type
  currentOutcomes(card: PreparedTrial, quizzingOnLemmas: boolean): Outcome[] {
    return (
      card.trial[this.trialsKey(quizzingOnLemmas)]?.times.map(([_t, o]) => o) ??
      []
    )
  }
  // how long is the most recent run of "good" outcomes?
  goodCount(card: PreparedTrial, quizzingOnLemmas: boolean): number {
    return countDone(this.currentOutcomes(card, quizzingOnLemmas))
  }
  // is this the first time this card has appeared in this sort of quiz?
  newCard(card: PreparedTrial, quizzingOnLemmas: boolean): boolean {
    const outcomes = this.currentOutcomes(card, quizzingOnLemmas)
    if (outcomes.length === 0) return true
    // belt and suspenders
    return outcomes.length === 1 && outcomes[0] === "first"
  }
  getConfig(): Configuration {
    return this.config
  }
  private quizKey(
    quizzingOnLemmas: boolean,
  ): "currentGlossQuiz" | "currentPhraseQuiz" {
    return quizzingOnLemmas ? "currentPhraseQuiz" : "currentGlossQuiz"
  }
  private trialsKey(quizzingOnLemmas: boolean): "phraseTrials" | "glossTrials" {
    return trialsKey(quizzingOnLemmas)
  }
}

export function trialsKey(
  quizzingOnLemmas: boolean,
): "phraseTrials" | "glossTrials" {
  return quizzingOnLemmas ? "phraseTrials" : "glossTrials"
}

// counts the length of the latest run of "good" outcomes
export function countDone(times: Outcome[]): number {
  let count = 0
  for (let i = times.length - 1; i >= 0; i--) {
    if (times[i] === "good") {
      count++
    } else {
      break
    }
  }
  return count
}
