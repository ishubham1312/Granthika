


import React from 'react'


import { Box, Chip, Divider, Typography } from '@mui/material'


import InfoOutlinedIcon from '@mui/icons-material/InfoOutlined'


import { dash } from '../utils'


export 
default 
function Placeholder({ title, path, description }) {  
return (    <Box className="placeholder-page">      <Box className="placeholder-head">        <Box sx={{ flex: 1, minWidth: 0 }}>          <Typography className="placeholder-title">{title || 'SOUL Form'}</Typography>          <Typography className="placeholder-path">{dash(path)}</Typography>        </Box>        <Chip size="small" variant="outlined" label="Granthika" />      </Box>      <Divider />      <Box className="placeholder-body">        <Box className="placeholder-icon">          <InfoOutlinedIcon sx={{ fontSize: 34 }} />        </Box>        <Typography className="placeholder-heading">Form workspace</Typography>        <Typography className="placeholder-text">          {description ||            `This Granthika form (${path || title}) is part of the installed application. Its live data is available through the shared SOUL database, and the corresponding backend service is ready to be connected to this workspace.`}        </Typography>        <Typography className="placeholder-text">          Use the module tabs to work with Circulation, Catalogue, Acquisition, Serials and          Administration records. This placeholder keeps the original SOUL window, tab and dialog          layout 
while the leaf form is being completed.        </Typography>      </Box>    </Box>  )}