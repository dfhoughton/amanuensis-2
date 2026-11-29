import {
  Alert,
  Box,
  Container,
  CssBaseline,
  Snackbar,
  ThemeProvider,
} from "@mui/material"
import React, { useEffect, useReducer } from "react"
import { errorHandler, reducer } from "../util/reducer"
import { AppTabs } from "../types/common"
import { theme } from "../util/theme"
import Tab from "@mui/material/Tab"
import TabContext from "@mui/lab/TabContext"
import TabList from "@mui/lab/TabList"
import TabPanel from "@mui/lab/TabPanel"
import CreateIcon from "@mui/icons-material/Create"
import LocalOfferIcon from "@mui/icons-material/LocalOffer"
import { AutoStories, Tune, Quiz } from "@mui/icons-material"
import { Note } from "./Note"
import { Dictionary } from "./Dictionary"
import { Configuration } from "./Configuration"
import { configuration } from "../util/database"
import { Tags } from "./Tags"
import { ErrorBoundary } from "react-error-boundary"
import { useCommunicationCenter } from "../hooks/communication_center"
import { SpacedRepetitionQuiz } from "./SpacedRepetitionQuiz"

/** the footprint Amanuensis requires */
const width = "500px"

const App: React.FC = () => {
  const [state, dispatch] = useReducer(reducer, {
    tab: AppTabs.Note,
  })
  useCommunicationCenter(dispatch)
  useEffect(() => {
    configuration()
      .then((c) => {
        dispatch({ action: "config", config: c ?? {} })
      })
      .catch(errorHandler(dispatch, "obtaining configuration for app"))
  }, [])
  return (
    <ErrorBoundary
      fallback={
        <Alert severity="error" sx={{ width }}>
          Something threw an exception. Sorry about that. Try closing Amanuensis
          and reopening it.
        </Alert>
      }
    >
      <ThemeProvider theme={theme}>
        <CssBaseline />
        <Container sx={{ width, px: 2 }}>
          {state.config && <TabContext value={state.tab}>
            <Box sx={{ borderBottom: 1, borderColor: "divider" }}>
              <TabList
                onChange={(_e, tab) => {
                  dispatch({ action: "tab", tab })
                }}
              >
                <Tab icon={<CreateIcon />} value={AppTabs.Note} />
                <Tab icon={<AutoStories />} value={AppTabs.Dictionary} />
                <Tab icon={<Quiz />} value={AppTabs.Quiz} />
                <Tab icon={<LocalOfferIcon />} value={AppTabs.Tags} />
                <Tab icon={<Tune />} value={AppTabs.Configuration} />
              </TabList>
            </Box>
            <TabPanel value={AppTabs.Note}>
              <Note state={state} dispatch={dispatch} />
            </TabPanel>
            <TabPanel value={AppTabs.Dictionary}>
              <Dictionary state={state} dispatch={dispatch} />
            </TabPanel>
            <TabPanel value={AppTabs.Quiz}>
              <SpacedRepetitionQuiz state={state} dispatch={dispatch} />
            </TabPanel>
            <TabPanel value={AppTabs.Tags}>
              <Tags dispatch={dispatch} />
            </TabPanel>
            <TabPanel value={AppTabs.Configuration}>
              <Configuration state={state} dispatch={dispatch} />
            </TabPanel>
          </TabContext>}
          <Snackbar
            open={!!state.message}
            autoHideDuration={state.messageDuration ?? 5000}
            anchorOrigin={{ vertical: "bottom", horizontal: "center" }}
            onClose={() => {
              dispatch({ action: "message" })
            }}
          >
            <Alert
              severity={state.messageLevel ?? "success"}
              variant="filled"
              onClose={() => {
                dispatch({ action: "message" })
              }}
            >
              {state.message}
            </Alert>
          </Snackbar>
        </Container>
      </ThemeProvider>
    </ErrorBoundary>
  )
}

export default App
