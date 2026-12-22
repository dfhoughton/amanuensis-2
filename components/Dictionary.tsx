import React, { useEffect, useMemo, useRef, useState } from "react"
import {
  AppState,
  exhaustiveGuard,
  FreeFormSearch,
  Language,
  Phrase,
  SearchResults,
  SearchTabs,
  SimilaritySearch,
  Sort,
  SortDirection,
  SortType,
  Tag,
  UrlSearch,
} from "../types/common"
import { Action, errorHandler } from "../util/reducer"
import {
  Avatar,
  Badge,
  Box,
  Button,
  Divider,
  IconButton,
  Menu,
  MenuItem,
  Modal,
  Pagination,
  Paper,
  Skeleton,
  Stack,
  SxProps,
  Tab,
  TextField,
  Theme,
  Tooltip,
  Typography,
} from "@mui/material"
import MergeIcon from "@mui/icons-material/Merge"
import DeleteIcon from "@mui/icons-material/Delete"
import LinkIcon from "@mui/icons-material/Link"
import SortIcon from "@mui/icons-material/Sort"
import ClearIcon from "@mui/icons-material/Clear"
import ArrowUpwardIcon from "@mui/icons-material/ArrowUpward"
import ArrowDownwardIcon from "@mui/icons-material/ArrowDownward"
import Grid from "@mui/material/Grid";
import isEqual from "lodash/isEqual"
import {
  createRelation,
  deletePhrase,
  knownTags,
  mergePhrases,
  perhapsStaleLanguages,
  phraseSearch,
  phrasesForRelations,
  phrasesOnPage,
  similaritySearch,
} from "../util/database"
import { TagWidget } from "./TagWidget"
import debounce from "lodash/debounce"
import { TabContext, TabList, TabPanel } from "@mui/lab"
import { ConfirmationModal } from "./ConfirmationModal"
import { TagChip } from "./TagChip"
import {
  defaultDistanceMetric,
  defaultMaxSimilarPhrases,
  DistanceMetric,
} from "../util/similarity_sorter"
import { sortTags } from "./Tags"
import { LanguageChip } from "./LanguageChip"
import { LanguagePicker } from "./LanguagePicker"
import { DistanceMetricDot } from "./Configuration"

const searchDefaults = {
  page: 1,
  pageSize: 10,
}

type DictionaryProps = {
  state: AppState
  dispatch: React.Dispatch<Action>
}

export const Dictionary: React.FC<DictionaryProps> = ({ state, dispatch }) => {
  const {
    freeSearch = searchDefaults,
    similaritySearch: sSearch = {
      phrase: "",
      metric: state.config?.distanceMetric ?? defaultDistanceMetric,
      limit: defaultMaxSimilarPhrases,
    },
    searchResults,
    searchTab = SearchTabs.Free,
    freeSearchResults,
    similaritySearchResults,
    urlSearch: uSearch = { url: "", limit: 10 }, // TODO: don't just type in these constants willy-nilly
    urlSearchResults,
    phrase,
  } = state
  const [fs, setFs] = useState<FreeFormSearch>(freeSearch)
  const [ss, setSs] = useState<SimilaritySearch>(sSearch)
  const [us, setUs] = useState<UrlSearch>(uSearch)
  // get initial search results
  useEffect(() => {
    if (searchTab === SearchTabs.Free) {
      if (
        !(
          searchResults &&
          isEqual(searchResults, freeSearchResults) &&
          isEqual(freeSearch, fs)
        )
      ) {
        const search = state.freeSearch ?? freeSearch
        phraseSearch(search)
          .then((searchResults) => {
            setFs(search)
            dispatch({ action: "search", searchResults, search })
          })
          .catch(errorHandler(dispatch, "searching for phrase"))
      }
    } else if (searchTab == SearchTabs.Similar) {
      const search = {
        ...(state.similaritySearch ?? sSearch),
        metric: state.config?.distanceMetric ?? defaultDistanceMetric,
      }
      if (
        !(
          searchResults &&
          isEqual(searchResults, similaritySearchResults) &&
          isEqual(sSearch, ss)
        )
      ) {
        similaritySearch(search)
          .then((searchResults) => {
            setSs(search)
            dispatch({
              action: "similaritySearch",
              searchResults,
              search,
            })
          })
          .catch(errorHandler(dispatch, "searching for similar phrases"))
      }
    } else {
      const search = state.urlSearch ?? uSearch
      if (
        !(
          searchResults &&
          isEqual(searchResults, urlSearchResults) &&
          isEqual(search, us)
        )
      ) {
        phrasesOnPage(search)
          .then((searchResults) => {
            setUs(search)
            dispatch({
              action: "urlSearch",
              searchResults,
              search,
            })
          })
          .catch(errorHandler(dispatch, "searching for phrases on page"))
      }
    }
  }, [
    freeSearch,
    sSearch,
    uSearch,
    searchResults,
    freeSearchResults,
    similaritySearchResults,
    urlSearchResults,
    searchTab,
    dispatch,
    fs, ss, us, state.config?.distanceMetric, state.freeSearch, state.similaritySearch, state.urlSearch
  ])
  const [languages, setLanguages] = useState<Language[]>([])
  useEffect(() => {
    perhapsStaleLanguages()
      .then((languages) => setLanguages(languages))
      .catch(errorHandler(dispatch, "obtaining available languages"))
  }, [dispatch])
  // we need related phrases for the link widgets
  useEffect(() => {
    if (!phrase?.id) return
    if (phrase.relations) {
      phrasesForRelations(phrase.relations)
        .then((relatedPhrases) => {
          relatedPhrases.delete(phrase.id!)
          dispatch({ action: "relatedPhrasesChanged", relatedPhrases })
        })
        .catch(errorHandler(dispatch, `obtaining related phrases for phrase ${phrase.lemma} (${phrase.id})`))
    } else {
      dispatch({ action: "relatedPhrasesChanged", relatedPhrases: new Map() })
    }
  }, [phrase?.relations, dispatch, phrase?.id, phrase?.lemma])
  return (
    <>
      <TabContext value={searchTab}>
        <Box sx={{ borderBottom: 1, borderColor: "divider" }}>
          <TabList
            onChange={(_e, val) =>
              dispatch({ action: "switchSearch", tab: val })
            }
          >
            <Tab label="Search" value={SearchTabs.Free} />
            <Tab label="Similar Phrases" value={SearchTabs.Similar} />
            <Tab label="Citations on Page" value={SearchTabs.Page} />
          </TabList>
        </Box>
        <TabPanel value={SearchTabs.Free}>
          <SearchForm
            languages={languages}
            searchResults={
              searchResults ?? {
                selected: -1,
                ...searchDefaults,
                pages: 0,
                total: 0,
                phrases: [],
              }
            }
            state={state}
            dispatch={dispatch}
          />
        </TabPanel>
        <TabPanel value={SearchTabs.Similar}>
          <SimilaritySearchForm
            languages={languages}
            state={state}
            dispatch={dispatch}
          />
        </TabPanel>
        <TabPanel value={SearchTabs.Page}>
          <UrlSearchForm state={state} dispatch={dispatch} />
        </TabPanel>
      </TabContext>
      {!searchResults && (
        <Stack spacing={1}>
          <Skeleton sx={{ fontSize: "2rem" }} />
          <Skeleton sx={{ fontSize: "2rem" }} />
          <Skeleton sx={{ fontSize: "2rem" }} />
        </Stack>
      )}
      {!!searchResults && (
        <SearchResultsWidget
          languages={languages}
          searchResults={searchResults}
          state={state}
          dispatch={dispatch}
        />
      )}
    </>
  )
}

type SearchFormProps = {
  languages: Language[] | undefined
  searchResults: SearchResults
  state: AppState
  dispatch: React.Dispatch<Action>
}

const SearchForm: React.FC<SearchFormProps> = ({
  languages,
  searchResults,
  state,
  dispatch,
}) => {
  const { freeSearch: search = { ...searchDefaults } } = state
  const lemmaRef = useRef<HTMLInputElement>(null)
  const freeTextRef = useRef<HTMLInputElement>(null)
  const [tags, setTags] = useState<Tag[] | undefined>()
  useEffect(() => {
    knownTags()
      .then((tags) => setTags(sortTags(tags)))
      .catch(errorHandler(dispatch, "obtaining available tags for general search"))
  }, [dispatch])
  const [_languageMenuAnchorEl, setLanguageMenuAnchorEl] =
    React.useState<null | HTMLElement>(null)
  const handleClear = () => {
    if (lemmaRef.current) lemmaRef.current.value = ""
    if (freeTextRef.current) freeTextRef.current.value = ""
    phraseSearch({})
      .then((searchResults) =>
        dispatch({
          action: "search",
          search: {},
          searchResults,
        })
      )
      .catch(errorHandler(dispatch, "clearing general search"))
  }
  return (
    <Stack spacing={1} sx={{ alignItems: "flex-start" }}>
      <TextSearchWidget
        placeholder="Lemma to search for"
        field="lemma"
        textRef={lemmaRef}
        search={search}
        searchResults={searchResults}
        dispatch={dispatch}
      />
      <TextSearchWidget
        placeholder="Text to search for"
        field="text"
        textRef={freeTextRef}
        search={search}
        searchResults={searchResults}
        dispatch={dispatch}
      />
      <Grid container columns={14} spacing={1} sx={{ width: "100%" }}>
        <Grid size={6}>
          <TagWidget
            tags={tags}
            languageIds={search.languages ?? []}
            presentTags={search.tags}
            addTag={(t) => {
              const tags = [...(search.tags ?? []), t.id!]
              const s = { ...search, tags, page: 1 }
              phraseSearch(s)
                .then((searchResults) =>
                  dispatch({
                    action: "search",
                    search: s,
                    searchResults,
                  })
                )
                .catch(errorHandler(dispatch, "searching for phrases after adding tag"))
            }}
            removeTag={(t) => {
              const tags = search.tags!.filter((tag) => tag !== t.id)
              const s = { ...search, tags, page: 1 }
              phraseSearch(s)
                .then((searchResults) =>
                  dispatch({
                    action: "search",
                    search: s,
                    searchResults,
                  })
                )
                .catch(errorHandler(dispatch, "searching for phrases after removing tag"))
            }}
          />
        </Grid>
        <Grid size={6}>
          <LanguagePicker
            languageIds={search.languages ?? []}
            languages={languages!}
            onDelete={(lang) => () => {
              const languages = (search.languages ?? []).filter(
                (la) => la !== lang.id
              )
              const s = { ...search, languages, page: 1 }
              phraseSearch(s)
                .then((searchResults) =>
                  dispatch({
                    action: "search",
                    search: s,
                    searchResults,
                  })
                )
                .catch(errorHandler(dispatch, "searching for phrases after removing language"))
            }}
            onAdd={(l) => () => {
              let languages = search.languages ?? []
              if (languages.some((lId: number) => lId === l.id)) {
                languages = languages.filter((lId) => lId !== l.id)
              } else {
                languages = [...languages, l.id!]
              }
              const s = { ...search, languages }
              phraseSearch(s)
                .then((searchResults) => {
                  dispatch({
                    action: "search",
                    search: s,
                    searchResults,
                  })
                  setLanguageMenuAnchorEl(null)
                })
                .catch(errorHandler(dispatch, "searching for phrases after adding language"))
            }}
          />
        </Grid>
        <Grid size={1}>
          <SortWidget state={state} search={search} dispatch={dispatch} />
        </Grid>
        <Grid size={1}>
          <ClearWidget onClear={handleClear} />
        </Grid>
      </Grid>
    </Stack>
  )
}

type ClearWidgetProps = {
  onClear: () => void
}
const ClearWidget: React.FC<ClearWidgetProps> = ({ onClear }) => (
  <Tooltip arrow title="clear search form">
    <IconButton
      color="primary"
      size="small"
      onClick={onClear}
    >
      <ClearIcon fontSize="inherit" />
    </IconButton>
  </Tooltip>
)

type SortWidgetProps = {
  state: AppState
  search: FreeFormSearch
  dispatch: React.Dispatch<Action>
}
const SortWidget: React.FC<SortWidgetProps> = ({ state, search, dispatch }) => {
  const [sortMenuAnchorEl, setSortMenuAnchorEl] =
    React.useState<null | HTMLElement>(null)
  const sortMenuAnchor = useRef<SVGSVGElement>(null)
  const sortMenuOpen = Boolean(sortMenuAnchorEl)
  const sort = state.freeSearch?.sort ?? {
    type: SortType.Lemma,
    direction: SortDirection.Ascending,
  }
  return (
    <>
      <Tooltip
        arrow
        title={
          <>
            Sort by lemma (L), creation date (C), time of last edit (E),
            ascending (<ArrowUpwardIcon fontSize="inherit" />) or descending (
            <ArrowDownwardIcon fontSize="inherit" />)
          </>
        }
      >
        <IconButton
          color="primary"
          size="small"
          onClick={(e) => setSortMenuAnchorEl(e.currentTarget)}
        >
          <Badge
            badgeContent={<SortBadgeDescription sort={sort} />}
            color="secondary"
            invisible={
              sort.direction === SortDirection.Ascending &&
              sort.type === SortType.Lemma
            }
          >
            <SortIcon fontSize="inherit" ref={sortMenuAnchor} />
          </Badge>
        </IconButton>
      </Tooltip>
      <Menu
        slotProps={{ list: { dense: true } }}
        anchorEl={sortMenuAnchorEl}
        open={sortMenuOpen}
        onClose={() => setSortMenuAnchorEl(null)}
        onKeyDown={(e) => {
          if (e.key === "Escape") {
            e.preventDefault()
            setSortMenuAnchorEl(null)
          }
        }}
      >
        {sorts.map(({ description, sort: s }, i) => (
          <MenuItem
            key={i}
            selected={s.type === sort.type && s.direction === sort.direction}
            onClick={() => {
              setSortMenuAnchorEl(null)
              search = { ...search, sort: s, page: 1 }
              phraseSearch(search)
                .then((searchResults) =>
                  dispatch({
                    action: "search",
                    search,
                    searchResults,
                  })
                )
                .catch(errorHandler(dispatch, "searching for phrases after sorting"))
            }}
          >
            {description}
          </MenuItem>
        ))}
      </Menu>
    </>
  )
}

const SortBadgeDescription: React.FC<{ sort: Sort }> = ({ sort: s }) => {
  const t =
    s.type === SortType.Lemma ? "L" : s.type === SortType.Creation ? "C" : "U"
  const d =
    s.direction == SortDirection.Ascending ? (
      <ArrowUpwardIcon fontSize="inherit" />
    ) : (
      <ArrowDownwardIcon fontSize="inherit" />
    )
  return (
    <Box sx={{ textWrap: "nowrap" }}>
      {t}
      {d}
    </Box>
  )
}

const sorts: Array<{ description: string; sort: Sort }> = [
  {
    description: "by lemma ascending",
    sort: { type: SortType.Lemma, direction: SortDirection.Ascending },
  },
  {
    description: "by lemma descending",
    sort: { type: SortType.Lemma, direction: SortDirection.Descending },
  },
  {
    description: "by creation date ascending",
    sort: { type: SortType.Creation, direction: SortDirection.Ascending },
  },
  {
    description: "by creation date descending",
    sort: { type: SortType.Creation, direction: SortDirection.Descending },
  },
  {
    description: "by time of last update ascending",
    sort: { type: SortType.Update, direction: SortDirection.Ascending },
  },
  {
    description: "by time of last update descending",
    sort: { type: SortType.Update, direction: SortDirection.Descending },
  },
]

type UrlSearchFormProps = {
  state: AppState
  dispatch: React.Dispatch<Action>
}
const UrlSearchForm: React.FC<UrlSearchFormProps> = ({ state, dispatch }) => {
  const search = state.urlSearch ?? {
    url: "",
    limit: 10,
  }
  const { url } = search
  return (
    <TextField
      hiddenLabel
      sx={{ width: "100%" }}
      placeholder="URL"
      defaultValue={url}
      variant="standard"
      onChange={
        debounce((e: React.ChangeEvent<HTMLInputElement>) => {
          const params: UrlSearch = {
            url: e.target.value,
          }
          phrasesOnPage(params)
            .then((searchResults) =>
              dispatch({
                action: "urlSearch",
                search: { ...search, page: 1 },
                searchResults,
              })
            )
            .catch(errorHandler(dispatch, "searching for phrases on page"))
        }, 500) as React.ChangeEventHandler<HTMLInputElement>
      }
    />
  )
}

type SimilaritySearchFormProps = {
  languages: Language[] | undefined
  state: AppState
  dispatch: React.Dispatch<Action>
}
const SimilaritySearchForm: React.FC<SimilaritySearchFormProps> = ({
  languages,
  state,
  dispatch,
}) => {
  const metric = state.config?.distanceMetric ?? defaultDistanceMetric
  const search = state.similaritySearch ?? {
    phrase: "",
    metric,
    languages: [],
    limit: defaultMaxSimilarPhrases,
  }
  const { phrase, languages: langs } = search
  const [metricMenuAnchorEl, setMetricMenuAnchorEl] =
    React.useState<null | HTMLElement>(null)
  const metricMenuAnchor = useRef<SVGSVGElement>(null)
  const metricMenuOpen = Boolean(metricMenuAnchorEl)

  return (
    <Grid container spacing={1} columns={12}>
      <Grid size={7}>
        <TextField
          hiddenLabel
          sx={{ width: "100%" }}
          placeholder="Phrase"
          defaultValue={phrase}
          variant="standard"
          onChange={
            debounce((e: React.ChangeEvent<HTMLInputElement>) => {
              const s = {
                ...(state.similaritySearch ?? search),
                phrase: e.target.value,
                page: 1,
              }
              similaritySearch(s)
                .then((searchResults) =>
                  dispatch({
                    action: "similaritySearch",
                    search: s,
                    searchResults,
                  })
                )
                .catch(errorHandler(dispatch, "searching for similar phrases after editing phrase"))
            }, 500) as React.ChangeEventHandler<HTMLInputElement>
          }
        />
      </Grid>
      <Grid size={4}>
        <LanguagePicker
          languageIds={langs ?? []}
          languages={languages ?? []}
          onDelete={(l) => () => {
            const languageIds = langs!.filter((lId) => lId !== l.id)
            const s = {
              ...(state.similaritySearch ?? search),
              languages: languageIds,
              page: 1,
            }
            similaritySearch(s)
              .then((searchResults) =>
                dispatch({
                  action: "similaritySearch",
                  search: s,
                  searchResults,
                })
              )
              .catch(errorHandler(dispatch, "searching for similar phrases after removing language"))
          }}
          onAdd={(l) => () => {
            const languageIds = [...(langs ?? []), l.id!]
            const s = {
              ...(state.similaritySearch ?? search),
              languages: languageIds,
              page: 1,
            }
            similaritySearch(s)
              .then((searchResults) =>
                dispatch({
                  action: "similaritySearch",
                  search: s,
                  searchResults,
                })
              )
              .catch(errorHandler(dispatch, "searching for similar phrases after adding language"))
          }}
        />
      </Grid>
      <Grid size={1}>
        <DistanceMetricDot metric={metric}>
          <Tooltip enterDelay={200} arrow title={`Similarity metric: ${metric}`}>
            <IconButton
              color="primary"
              size="small"
              onClick={(e) => setMetricMenuAnchorEl(e.currentTarget)}
            >
              <SortIcon fontSize="inherit" ref={metricMenuAnchor} />
            </IconButton>
          </Tooltip>
        </DistanceMetricDot>
        <Menu
          slotProps={{ list: { dense: true } }}
          anchorEl={metricMenuAnchorEl}
          open={metricMenuOpen}
          onClose={() => setMetricMenuAnchorEl(null)}
          onKeyDown={(e) => {
            if (e.key === "Escape") {
              e.preventDefault()
              setMetricMenuAnchorEl(null)
            }
          }}
        >
          {Object.values(DistanceMetric).map((m) => {
            const selected = m === metric
            return (
              <MenuItem
                key={m}
                value={m}
                disabled={selected}
                selected={selected}
                onClick={() => {
                  const s = { ...(state.similaritySearch ?? search), metric, page: 1 }
                  similaritySearch(s)
                    .then((searchResults) =>
                      dispatch({
                        action: "similaritySearch",
                        search: s,
                        searchResults,
                      })
                    )
                    .catch(errorHandler(dispatch, "searching for similar phrases after changing metric"))
                  const config = state.config ?? {}
                  dispatch({
                    action: "distanceMetric",
                    config: { ...config, distanceMetric: m },
                  })
                  setMetricMenuAnchorEl(null)
                }}
              >
                <DistanceMetricDot metric={m} />
              </MenuItem>
            )
          })}
        </Menu>
      </Grid>
    </Grid>
  )
}

type TextSearchWidgetProps = {
  placeholder: string
  field: "lemma" | "text"
  textRef: React.Ref<HTMLInputElement>
  search: FreeFormSearch
  searchResults: SearchResults
  dispatch: React.Dispatch<Action>
}
const TextSearchWidget: React.FC<TextSearchWidgetProps> = ({
  placeholder,
  field,
  textRef,
  search,
  searchResults,
  dispatch,
}) => {
  const ts = search[field] ?? {
    text: "",
    whole: false,
    exact: false,
    caseSensitive: false,
  }
  return (
    <Grid container spacing={1} columns={11} sx={{ width: "100%" }}>
      <Grid size={9}>
        <TextField
          sx={{ width: "100%" }}
          onChange={
            debounce((e: React.ChangeEvent<HTMLInputElement>) => {
              const nextTs = { ...ts, text: e.target.value }
              const nextSearch = { ...search, [field]: nextTs, page: 1 }
              phraseSearch(nextSearch)
                .then((searchResults) =>
                  dispatch({
                    action: "search",
                    search: nextSearch,
                    searchResults,
                  })
                )
                .catch(errorHandler(dispatch, "searching for phrases after editing text"))
            }, 500) as React.ChangeEventHandler<HTMLInputElement>
          }
          variant="standard"
          hiddenLabel
          placeholder={placeholder}
          defaultValue={ts.text}
          inputRef={textRef}
        />
      </Grid>
      <Grid container size={2} spacing={0.75} columns={3}>
        <Grid size={1}>
          <BooleanBubble
            search={search}
            searchResults={searchResults}
            field={field}
            subField="whole"
            dispatch={dispatch}
          />
        </Grid>
        <Grid size={1}>
          <BooleanBubble
            search={search}
            searchResults={searchResults}
            field={field}
            subField="exact"
            dispatch={dispatch}
          />
        </Grid>
        <Grid size={1}>
          <BooleanBubble
            search={search}
            searchResults={searchResults}
            field={field}
            subField="caseSensitive"
            dispatch={dispatch}
          />
        </Grid>
      </Grid>
    </Grid>
  )
}

type BooleanBubbleProps = {
  search: FreeFormSearch
  searchResults: SearchResults
  field: "lemma" | "text"
  subField: "whole" | "exact" | "caseSensitive"
  dispatch: React.Dispatch<Action>
}
const BooleanBubble: React.FC<BooleanBubbleProps> = ({
  search,
  searchResults,
  field,
  subField,
  dispatch,
}) => {
  const ts = search[field] ?? {
    text: "",
    whole: false,
    exact: false,
    caseSensitive: false,
  }
  const on = ts[subField]
  let letter,
    explanation,
    checked = on
  switch (subField) {
    case "whole":
      letter = "w"
      explanation =
        "whole words: the first at last letters typed should be at word boundaries"
      break
    case "exact":
      letter = "f"
      explanation =
        "fuzzy match: other characters may appear between the letters typed"
      checked = !on
      break
    case "caseSensitive":
      letter = "i"
      explanation = "case insensitive: disregard case"
      checked = !on
      break
    default:
      exhaustiveGuard(subField)
  }
  const sx = {
    width: "20px",
    height: "20px",
    fontSize: "0.75rem",
    fontWeight: 800,
    cursor: "pointer",
  }
  if (checked) (sx as any).bgcolor = "primary.main" // eslint-disable-line @typescript-eslint/no-explicit-any
  return (
    <Tooltip arrow title={explanation} enterDelay={1000}>
      <Avatar
        sx={sx}
        onClick={() => {
          const nextTs = { ...ts, [subField]: !on }
          const nextSearch = { ...search, [field]: nextTs, page: 1 }
          if (/\S/.test(nextTs.text)) {
            phraseSearch(nextSearch)
              .then((searchResults) =>
                dispatch({ action: "search", search: nextSearch, searchResults })
              )
              .catch(errorHandler(dispatch, `searching for phrases after clicking ${letter} boolean bubble`))
          } else {
            dispatch({ action: "search", search: nextSearch, searchResults })
          }
        }}
      >
        {letter}
      </Avatar>
    </Tooltip>
  )
}

const SearchResultsWidget: React.FC<SearchFormProps> = ({
  state,
  searchResults,
  dispatch,
  languages,
}) => {
  const [mergePhrase, setMergePhrase] = useState<Phrase>()
  const [deletedPhrase, setDeletedPhrase] = useState<Phrase>()
  const { phrase } = state
  const { phrases, page, pages, total, pageSize } = searchResults
  const firstResult = pageSize * (page - 1) + 1
  const lastResult = firstResult + phrases.length - 1
  const iconStyle: SxProps<Theme> = { position: "relative", top: "4px" }
  return (
    <>
      <Stack spacing={1} sx={{ alignItems: "flex-start", width: "100%" }}>
        <Stack
          direction="row"
          spacing={0.5}
          sx={{
            width: "100%",
            justifyContent: "space-between",
            flexWrap: "nowrap",
          }}
        >
          <Pagination
            page={page}
            count={pages}
            size="small"
            siblingCount={0}
            onChange={(_e, p) => {
              if (state.searchTab === SearchTabs.Free) {
                const s: FreeFormSearch = { ...state.freeSearch, page: p }
                phraseSearch(s)
                  .then((results) =>
                    dispatch({
                      action: "search",
                      search: s,
                      searchResults: results,
                    })
                  )
                  .catch(errorHandler(dispatch, "searching for phrases after clicking pagination"))
              } else if (state.searchTab === SearchTabs.Page) {
                const s: UrlSearch = { ...state.urlSearch, page: p } as UrlSearch
                phrasesOnPage(s).then((results) =>
                  dispatch({
                    action: "urlSearch",
                    search: s,
                    searchResults: results,
                  })
                )
              } else {
                const s: SimilaritySearch = {
                  ...state.similaritySearch,
                  page: p,
                } as SimilaritySearch
                similaritySearch(s)
                  .then((results) =>
                    dispatch({
                      action: "similaritySearch",
                      search: s,
                      searchResults: results,
                    })
                  )
                  .catch(errorHandler(dispatch, "searching for phrases after clicking pagination"))
              }
            }}
          />
          <Box sx={{ fontSize: "0.875rem" }}>
            {total === 0 && <b>none found</b>}
            {total > 0 && (
              <>
                <b>{firstResult}</b> &ndash; <b>{lastResult}</b> of{" "}
                <b>{total}</b>
              </>
            )}
          </Box>
        </Stack>
        {phrases.map((p, i) => {
          const selected = p.id === phrase?.id
          const unmergeable = selected || !phrase
          const linked = !!phrase?.relatedPhrases?.has(p.id!)
          const unlinkable = unmergeable || linked || !phrase.id // you can't link to an unsaved phrase
          const lang = languages?.find((l) => l.id === p.languageId)
          return (
            <Box
              key={p.id}
              sx={{ width: "100%", cursor: "pointer" }}
              onClick={() => dispatch({ action: "selectResult", selected: i })}
            >
              <Divider sx={{ mb: 1 }} />
              <Paper
                elevation={0}
                sx={selected ? { bgcolor: "primary.light" } : undefined}
              >
                <Stack
                  direction="row"
                  spacing={1}
                  sx={{ p: 0.5, justifyContent: "space-between" }}
                >
                  <Box sx={{ fontWeight: 600 }}>{p.lemma}</Box>
                  <Box
                    sx={{
                      whiteSpace: "nowrap",
                      overflow: "hidden",
                      textOverflow: "ellipsis",
                    }}
                  >
                    {p.note}
                  </Box>
                  <Stack direction="row" spacing={0.5}>
                    {!!lang && (
                      <LanguageChip title={lang.name} locale={lang.locale!} />
                    )}
                    <Tooltip
                      arrow
                      enterDelay={500}
                      title={
                        unmergeable ? (
                          ""
                        ) : (
                          <>
                            merge with <i>{state.phrase!.lemma}</i>
                          </>
                        )
                      }
                    >
                      <MergeIcon
                        color={unmergeable ? "disabled" : "primary"}
                        fontSize="inherit"
                        sx={iconStyle}
                        onClick={
                          selected || !state.phrase
                            ? undefined
                            : (e) => {
                              e.stopPropagation()
                              setMergePhrase(p)
                            }
                        }
                      />
                    </Tooltip>
                    <Tooltip
                      arrow
                      enterDelay={500}
                      title={
                        linked ? (
                          <>
                            related to <i>{phrase!.lemma}</i>
                          </>
                        ) : unlinkable ? (
                          ""
                        ) : (
                          <>
                            mark as related to <i>{phrase!.lemma}</i>
                          </>
                        )
                      }
                    >
                      <LinkIcon
                        color={
                          linked
                            ? "success"
                            : unlinkable
                              ? "disabled"
                              : "primary"
                        }
                        fontSize="inherit"
                        sx={{ ...iconStyle, borderRadius: "50%", ...(linked ? { border: "1px solid green", borderColor: "success.main" } : {}) }}
                        onClick={
                          unlinkable
                            ? undefined
                            : (e) => {
                              e.stopPropagation()
                              createRelation(p, phrase!)
                                .then((id) => {
                                  const relations = [
                                    ...(phrase!.relations ?? []),
                                    id,
                                  ]
                                  dispatch({
                                    action: "relationsChanged",
                                    relations,
                                    message: `${phrase!.lemma
                                      } is now linked to ${p.lemma}`,
                                    messageDuration: 2500
                                  })
                                })
                                .catch(errorHandler(dispatch, "creating relation after clicking link icon"))
                            }
                        }
                      />
                    </Tooltip>
                    <DeleteIcon
                      color={"warning"}
                      fontSize="inherit"
                      sx={iconStyle}
                      onClick={(e) => {
                        e.stopPropagation()
                        setDeletedPhrase(p)
                      }}
                    />
                  </Stack>
                </Stack>
              </Paper>
            </Box>
          )
        })}
      </Stack>
      <MergeModal
        key={mergePhrase?.id ?? "closed"}
        from={mergePhrase}
        to={state.phrase}
        close={() => setMergePhrase(undefined)}
        dispatch={dispatch}
      />
      <ConfirmationModal
        title={
          <>
            Delete <i>{deletedPhrase?.lemma}</i>
          </>
        }
        open={!!deletedPhrase}
        setOpen={(b) => !b && setDeletedPhrase(undefined)}
        okHandler={() => {
          deletePhrase(deletedPhrase!)
            .then(() => {
              setDeletedPhrase(undefined)
              dispatch({ action: "phraseDeleted", phrase: deletedPhrase! })
            })
            .catch(errorHandler(dispatch, "deleting phrase after clicking ok button in confirmation modal"))
        }}
      >
        This action is irreversible!
      </ConfirmationModal>
    </>
  )
}

type MergeModalProps = {
  from?: Phrase
  to?: Phrase
  close: VoidFunction
  dispatch: React.Dispatch<Action>
}
const MergeModal: React.FC<MergeModalProps> = ({
  from: initialFrom,
  to: initialTo,
  close,
  dispatch,
}) => {
  // in the case of an unsaved phrase, we want to switch which is from and which is to
  let f = initialTo && initialTo.id === undefined ? initialTo : initialFrom
  let to = initialTo && initialTo.id === undefined ? initialFrom : initialTo
  // always merge the newer into the older
  if (f?.id !== undefined && to?.id !== undefined && f.id < to.id) [f, to] = [to, f]
  const emptyPhrase = useMemo(() => ({
    lemma: "",
    tags: [],
    citations: [],
    updatedAt: new Date(),
    createdAt: new Date(),
  }), [])
  const [merged, setMerged] = useState<Phrase>({ ...(to ?? emptyPhrase) })
  const [from, setFrom] = useState<Phrase>({ ...(f ?? emptyPhrase) })
  const [tags, setTags] = useState<Tag[]>([])
  useEffect(() => {
    knownTags()
      .then((tags) => setTags(tags))
      .catch(errorHandler(dispatch, "obtaining tags for merge modal"))
  }, [dispatch])
  const closeAll = () => {
    close()
    setMerged(emptyPhrase)
    setFrom(emptyPhrase)
  }
  // do we need to merge anything other than citations?
  const anyMerging =
    f?.lemma &&
    to?.lemma &&
    (f.lemma !== to.lemma ||
      f.note !== to.note ||
      f.elaboration !== to.elaboration ||
      f.tags?.length !== to.tags?.length ||
      (f.tags && !to.tags) ||
      (to.tags && !f.tags) ||
      f.tags!.some((ft) => !to.tags!.some((mt) => mt === ft)))
  return (
    <Modal
      open={!!(from.lemma && to?.lemma)}
      onClose={close}
      aria-labelledby="modal-modal-title"
      aria-describedby="modal-modal-description"
    >
      <Stack
        onKeyDown={(e) => {
          if (e.key === "Escape") {
            e.preventDefault()
            close()
          }
        }}
        spacing={1}
      >
        <Typography id="modal-modal-title" variant="h6" component="h2">
          Merge <i>{from?.lemma}</i> into <i>{merged?.lemma}</i>
        </Typography>
        <Typography id="modal-modal-description" sx={{ m: 2 }}>
          Information from <i>{from?.lemma}</i> to merge into <i>{to?.lemma}</i>
          . If only one entry has a particular field, that field will be used in
          the merged result.
        </Typography>
        {!anyMerging && (
          <>
            There are no conflicting fields between <i>{from?.lemma}</i> and{" "}
            <i>{to?.lemma}</i>. All the citations in the former will be
            transferred to the latter.
          </>
        )}
        {anyMerging && (
          <Stack
            spacing={1}
            direction="column"
            sx={{ mx: "-1.25rem !important" }}
          >
            <Grid
              container
              wrap="nowrap"
              columns={2}
              spacing={0.5}
              sx={{ width: "100%" }}
            >
              <Grid size={1} sx={{ textAlign: "center" }}>
                <i>{from.lemma}</i>
              </Grid>
              <Grid size={1} sx={{ textAlign: "center" }}>
                <i>{to?.lemma}</i>
              </Grid>
            </Grid>
            <ComparisonWidget
              from={from}
              to={merged}
              label="Lemma"
              field="lemma"
              setMerged={setMerged}
            />
            <ComparisonWidget
              from={from}
              to={merged}
              label="Note"
              field="note"
              multiline
              setMerged={setMerged}
            />
            <ComparisonWidget
              from={from}
              to={merged}
              label="Elaboration"
              field="elaboration"
              multiline
              setMerged={setMerged}
            />
            {!!(f?.tags?.length && to?.tags?.length) && (
              <Grid
                container
                wrap="nowrap"
                columns={2}
                spacing={0.5}
                sx={{ width: "100%" }}
              >
                <Grid size={1}>
                  <Box>
                    {!!tags?.length && from.tags?.map((t) => {
                      const tag = tags.find((tag) => tag.id === t)!
                      const common = merged.tags!.some((o) => o === t)
                      return (
                        <TagChip
                          key={tag.id}
                          tag={tag}
                          onDelete={
                            common
                              ? undefined
                              : () => {
                                const tags = from.tags!.filter(
                                  (t2) => t2 !== t
                                )
                                setFrom({ ...from, tags })
                              }
                          }
                          onClick={
                            common
                              ? undefined
                              : () => {
                                const tags = [...merged.tags!, t]
                                setMerged({ ...merged, tags })
                              }
                          }
                        />
                      )
                    })}
                  </Box>
                </Grid>
                <Grid size={1}>
                  <Box>
                    {!!tags?.length && merged.tags!.map((t) => {
                      const tag = tags.find((tag) => tag.id === t)!
                      return (
                        <TagChip
                          key={tag.id}
                          tag={tag}
                          onDelete={() => {
                            const tags = merged.tags!.filter((t2) => t2 !== t)
                            setMerged({ ...merged, tags })
                          }}
                        />
                      )
                    })}
                  </Box>
                </Grid>
              </Grid>
            )}
          </Stack>
        )}
        <Stack
          spacing={2}
          direction="row"
          sx={{
            justifyContent: "flex-end",
            alignItems: "center",
          }}
        >
          <Button
            variant="contained"
            onClick={() => {
              mergePhrases(merged, f!)
                .then((phrase) => {
                  dispatch({ action: "merged", phrase })
                  closeAll()
                })
                .catch(errorHandler(dispatch, "merging phrases after clicking merge button"))
            }}
          >
            Merge
          </Button>
          <Button variant="outlined" onClick={closeAll}>
            Cancel
          </Button>
        </Stack>
      </Stack>
    </Modal>
  )
}

type ComparisonWidgetProps = {
  label: string
  from?: Phrase
  to?: Phrase
  field: keyof Phrase
  multiline?: boolean
  setMerged: (p: Phrase) => void
}
const ComparisonWidget: React.FC<ComparisonWidgetProps> = ({
  label,
  from,
  to,
  field,
  multiline,
  setMerged,
}) => {
  if (
    !(
      from &&
      to &&
      from[field] &&
      to[field] &&
      /\S/.test(from[field] as string) &&
      /\S/.test(to[field] as string)
    )
  )
    return <></>
  const onChange = debounce((e: React.ChangeEvent<HTMLInputElement>) => {
    setMerged({ ...to, [field]: e.target.value })
  }, 250)
  return (
    <Grid
      container
      columns={2}
      spacing={0.5}
      wrap="nowrap"
      sx={{ width: "100%" }}
    >
      <Grid size={1}>
        <TextField
          fullWidth
          label={label}
          margin="dense"
          size="small"
          multiline={multiline}
          defaultValue={from[field]}
          disabled
        />
      </Grid>
      <Grid size={1}>
        <TextField
          fullWidth
          label={label}
          margin="dense"
          size="small"
          multiline={multiline}
          defaultValue={to[field]}
          onChange={onChange}
        />
      </Grid>
    </Grid>
  )
}
