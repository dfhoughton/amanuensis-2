import HelpOutlineIcon from "@mui/icons-material/HelpOutlineOutlined"
import { Link, Tooltip } from "@mui/material"
import React from "react"
import { sendMessageToActiveTab } from "../util/extension"

export type HelpLinkProps = {
  anchor: string
  title: string
}

export const HelpLink: React.FC<HelpLinkProps> = ({ anchor, title }) => {
  return (
    <Link
      sx={{ cursor: "pointer" }}
      onClick={async () => {
        try {
          await sendMessageToActiveTab({ action: "help", anchor })
        } catch (error) {
          console.error("could not open Amanuensis documentation", error)
        }
      }}
    >
      <Tooltip
        arrow
        enterDelay={200}
        title={`go to the Amanuensis documentation concerning ${title}`}
      >
        <HelpOutlineIcon />
      </Tooltip>
    </Link>
  )
}

export default HelpLink
