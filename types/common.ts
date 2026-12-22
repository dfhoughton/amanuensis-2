import { AlertColor, AlertPropsColorOverrides } from "@mui/material"
import { DistanceMetric } from "../util/similarity_sorter"
import { QuizSignature } from "../util/spaced_repetition"

// a representation of a selection
export type Selection = {
  path: string // somewhat optimized/generalized CSS selector to find the common parent node holding the anchor and focus
  anchor: SelectableNode // where the selection starts
  focus: SelectableNode // where the selection ends
}

// representing the anchor or focus of a selection
export type SelectableNode = {
  path: string // a CSS selector providing an *absolute* path (relative to a common parent) of the DOM node which is contains the relevant text node
  offset: number // the character offset from the beginning of the relevant text node
  parentOffset?: number // the index of the relevant text node among the children of the parent node -- absent if the point in question is not within a text node
}

export interface Citation {
  phrase: string
  before: string
  after: string
  when: Date
  note?: string
  tags?: number[] // foreign keys into the tags table
  title?: string
  url?: string
  locale?: string // the locale provided by the browser for this particular citation
  canonical?: boolean
}

// a link between two phrases
export type Relation = {
  id?: number
  p1: number // a phrase id
  p2: number // another phrase id
}

export interface Phrase {
  id?: number
  lemma: string
  note?: string
  elaboration?: string
  tags?: number[] // foreign keys into the tags table
  relations?: number[] // a collection of relation ids
  languageId?: number
  relatedPhrases?: Map<number, [number, Phrase]> // a cache of phrases pulled down from relations
  citations: Citation[]
  updatedAt: Date
  createdAt: Date
}

export interface dictionary {
  language: Language
  phrases: Phrase[]
}

export enum AppTabs {
  Note = "note",
  Dictionary = "dictionary",
  Tags = "tags",
  Configuration = "configuration",
  Quiz = "quiz",
}

export enum SearchTabs {
  Free = "free",
  Similar = "similar",
  Page = "page",
}

export type TextSearch = {
  text: string
  exact: boolean
  whole: boolean
  caseSensitive: boolean
}

export enum SortType {
  Lemma,
  Creation,
  Update,
}

export enum SortDirection {
  Ascending,
  Descending,
}

export type Sort = {
  type: SortType
  direction: SortDirection
}

// used to find phrases in the dictionary
export type FreeFormSearch = {
  lemma?: TextSearch
  text?: TextSearch
  tags?: number[]
  languages?: number[]
  pageSize?: number
  page?: number
  sort?: Sort
}

// used to find phrases a citation/phrase might be merged with
export type SimilaritySearch = {
  phrase: string
  limit: number
  metric: DistanceMetric
  languages?: number[]
  pageSize?: number
  page?: number
}

// used to search for all citations at a particular URL
export type UrlSearch = {
  url: string
  pageSize?: number
  page?: number
}

export type SearchResults = {
  selected: number // which individual result is selected
  page: number // redundant
  pageSize: number // redundant
  pages: number
  total: number
  phrases: Phrase[]
}

export type MessageLevel = AlertColor | keyof AlertPropsColorOverrides

export type AppState = {
  tab: AppTabs
  phrase?: Phrase
  maybeMeld?: Phrase[] // phrases in a compatible locale which an identical citation phrase (modulo case)
  citationIndex?: number // which citation is currently displayed
  priorPhrase?: Phrase // so we can see when phrase is dirty and should be saved
  languageId?: number // do we need this?
  message?: string // triggers the display of a toast
  messageLevel?: MessageLevel // colors the toast
  messageDuration?: number // how long the toast is displayed
  config?: Configuration
  freeSearch?: FreeFormSearch
  similaritySearch?: SimilaritySearch
  searchResults?: SearchResults
  freeSearchResults?: SearchResults
  similaritySearchResults?: SearchResults
  urlSearch?: UrlSearch
  urlSearchResults?: SearchResults
  searchTab?: SearchTabs
  quizzingOnLemmas?: boolean
  history?: number[] // the history of phrases visited
}

export type Configuration = {
  id?: number // here to make configuration compatible with indexeddb
  distanceMetric?: DistanceMetric
  maxSimilarPhrases?: number
  // the number of as yet untested phrases Amanuensis will attempt to provide
  // in a fresh quiz
  newPhrases?: number
  // if you click "good" this many times in a row for a particular phrase in a quiz, this will
  // auto-graduate it to "done"
  autoGraduateCount?: number
  // the state of the last quiz started where the phrases were the questions
  currentPhraseQuiz?: QuizSignature
  // the state of the last quiz started where the glosses were the questions
  currentGlossQuiz?: QuizSignature
  // scaling factor used when determining when next to quiz a phrase; ranges from 0.1 to 1.9
  // with 1.0 being the default
  quizScalingFactor?: number
}

export type Language = {
  id?: number
  name: string
  locale?: string // the expected locale for this language
  // the keys are the two-letter locale identifiers a browser may identify this language by
  // the values are the number of citations for the given language with this locale
  locales: Record<string, number>
  // ordered list of strings to use for normalization before similarity comparison
  graphemeEquivalenceClasses?: GraphemeEquivalenceClass[]
  count: number // number of phrases assigned to language -- this is a denormalization
}

// the base string normalized to and the strings normalized from
export type GraphemeEquivalenceClass = [base: string, equivalents: string[]]

export const DEFAULT_TAG_GROUP_NAME = "default"
export const DEFAULT_TAG_GROUP_DESCRIPTION =
  "the tag group holding tags without a more specific group"

export type TagGroup = {
  id?: number
  name: string
  description?: string
  color: string
  bgcolor: string
  languages?: number[]
  order: number
}

// for tagging notes and citations
export type Tag = {
  id?: number
  name: string
  description?: string
  groupId?: number
  languages?: number[]
  color?: string
  bgcolor?: string
  groupOrder?: number
  effectiveLanguages?: number[]
}

// borrowing from https://www.meticulous.ai/blog/safer-exhaustive-switch-statements-in-typescript
export function exhaustiveGuard(_value: never): never {
  throw new Error(
    `ERROR! Reached forbidden guard function with unexpected value: ${JSON.stringify(
      _value
    )}`
  )
}
