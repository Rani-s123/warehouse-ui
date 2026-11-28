import { createTheme } from '@mui/material';

// Cell colours: white text on each meets WCAG AA contrast (>= 4.5:1).
export const cellColors = {
  free: '#2e7d32',
  occupied: '#c62828',
  transfer: '#1565c0',
};

export const theme = createTheme({
  palette: {
    primary: { main: '#1e3a5f' },
    background: { default: '#f4f6f8' },
  },
  shape: { borderRadius: 8 },
  components: {
    MuiButton: { defaultProps: { disableElevation: true } },
  },
});
