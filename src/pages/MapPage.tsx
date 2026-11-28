import { useCallback, useMemo, useRef, useState } from 'react';
import {
  Alert,
  Box,
  Button,
  Card,
  CardContent,
  Chip,
  Skeleton,
  Snackbar,
  Stack,
  Typography,
  useMediaQuery,
  useTheme,
} from '@mui/material';
import Grid from '@mui/material/Grid2';
import AddBoxIcon from '@mui/icons-material/AddBox';
import OutboxIcon from '@mui/icons-material/Outbox';
import { api } from '../api/client';
import type { Pallet, WarehouseMap } from '../api/types';
import { can, useAuth } from '../auth/AuthContext';
import LoadDialog from '../components/LoadDialog';
import PalletDetails from '../components/PalletDetails';
import UnloadDialog from '../components/UnloadDialog';
import WarehouseGrid, { cellState, Legend } from '../components/WarehouseGrid';
import { usePolling } from '../hooks/usePolling';

const POLL_MS = 3000;

export default function MapPage() {
  const { user } = useAuth();
  const perms = can(user?.role);
  const fetchMap = useCallback((signal: AbortSignal) => api<WarehouseMap>('/api/warehouse/map/', { signal }), []);
  const { data, error, lastUpdated, refresh } = usePolling(fetchMap, POLL_MS);
  const [selected, setSelected] = useState<string | null>(null);
  const [loadOpen, setLoadOpen] = useState(false);
  // Snapshot of the pallet the user confirmed; the server rejects the unload if it is no longer there.
  const [unloadTarget, setUnloadTarget] = useState<Pallet | null>(null);
  const [notice, setNotice] = useState<{ message: string; severity: 'success' | 'error' } | null>(null);

  const theme = useTheme();
  const stacked = useMediaQuery(theme.breakpoints.down('md'));
  const panelRef = useRef<HTMLDivElement>(null);

  const selectedLoc = data?.locations.find((l) => l.code === selected) ?? null;
  const freeLocations = useMemo(
    () => (data?.locations ?? []).filter((l) => !l.is_transfer && !l.pallet).map((l) => l.code),
    [data],
  );
  const shuttleDown = data?.shuttle ? !data.shuttle.operations_available : false;

  const select = (code: string) => {
    setSelected(code);
    // On phones the details panel sits below the grid; bring it into view.
    if (stacked) window.setTimeout(() => panelRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 0);
  };

  return (
    <Stack spacing={2}>
      <Stack direction={{ xs: 'column', sm: 'row' }} spacing={1} justifyContent="space-between" alignItems={{ sm: 'center' }}>
        <Box>
          <Typography variant="h5" component="h1">
            Warehouse map
          </Typography>
          <Typography variant="body2" color="text.secondary" data-testid="last-updated">
            {lastUpdated ? `Live · updated ${lastUpdated.toLocaleTimeString()}` : 'Loading…'}
          </Typography>
        </Box>
        {perms.operateStock && (
          <Button
            variant="contained"
            startIcon={<AddBoxIcon />}
            onClick={() => setLoadOpen(true)}
            disabled={!data || shuttleDown}
            sx={{ alignSelf: { xs: 'stretch', sm: 'center' } }}
          >
            Load pallet
          </Button>
        )}
      </Stack>

      {error && (
        <Alert severity="error" role="alert">
          Could not refresh the map: {error.message} {data && 'Showing the last known state.'}
        </Alert>
      )}

      {shuttleDown && data?.shuttle && (
        <Alert severity="warning" data-testid="shuttle-warning">
          Shuttle {data.shuttle.identifier} is {data.shuttle.status}. Loading and unloading are unavailable until it is
          back in service.
        </Alert>
      )}

      {data && (
        <Stack direction="row" spacing={1} flexWrap="wrap" useFlexGap data-testid="map-summary">
          <Chip label={`Occupied ${data.summary.occupied}`} sx={{ bgcolor: '#ffebee' }} data-testid="summary-occupied" />
          <Chip label={`Free ${data.summary.free}`} sx={{ bgcolor: '#e8f5e9' }} data-testid="summary-free" />
          <Chip label={`Capacity ${data.summary.capacity}`} variant="outlined" />
        </Stack>
      )}

      <Grid container spacing={2}>
        <Grid size={{ xs: 12, md: 8 }}>
          <Card>
            <CardContent sx={{ p: { xs: 1.5, sm: 2 } }}>
              {data ? (
                <WarehouseGrid locations={data.locations} selected={selected} onSelect={select} />
              ) : (
                <Skeleton variant="rounded" height={420} />
              )}
              <Box sx={{ mt: 2 }}>
                <Legend />
              </Box>
            </CardContent>
          </Card>
        </Grid>
        <Grid size={{ xs: 12, md: 4 }}>
          <Card data-testid="location-panel" ref={panelRef} sx={{ scrollMarginTop: 72 }}>
            <CardContent>
              {!selectedLoc && (
                <Typography color="text.secondary">Select a location on the map to see its details.</Typography>
              )}
              {selectedLoc && (
                <Stack spacing={2}>
                  <Stack direction="row" spacing={1} alignItems="center">
                    <Typography variant="h6" component="h2">
                      Location {selectedLoc.code}
                    </Typography>
                    <Chip
                      size="small"
                      data-testid="panel-state"
                      label={{ transfer: 'Transfer point', occupied: 'Occupied', free: 'Free' }[cellState(selectedLoc)]}
                      color={{ transfer: 'primary', occupied: 'error', free: 'success' }[cellState(selectedLoc)] as 'primary' | 'error' | 'success'}
                    />
                  </Stack>
                  {selectedLoc.is_transfer && (
                    <Typography variant="body2">
                      A1 is the transfer point. Pallets are palletized here before loading and leave stock here after
                      unloading. It never holds stock.
                    </Typography>
                  )}
                  {!selectedLoc.is_transfer && !selectedLoc.pallet && (
                    <>
                      <Typography variant="body2">This storage location is free.</Typography>
                      {perms.operateStock && (
                        <Button
                          variant="outlined"
                          startIcon={<AddBoxIcon />}
                          onClick={() => setLoadOpen(true)}
                          disabled={shuttleDown}
                        >
                          Load pallet to {selectedLoc.code}
                        </Button>
                      )}
                    </>
                  )}
                  {selectedLoc.pallet && (
                    <>
                      <PalletDetails pallet={selectedLoc.pallet} />
                      {perms.operateStock && (
                        <Button
                          variant="contained"
                          color="error"
                          startIcon={<OutboxIcon />}
                          onClick={() => setUnloadTarget(selectedLoc.pallet)}
                          disabled={shuttleDown}
                        >
                          Unload to A1
                        </Button>
                      )}
                    </>
                  )}
                </Stack>
              )}
            </CardContent>
          </Card>
        </Grid>
      </Grid>

      {perms.operateStock && (
        <>
          <LoadDialog
            open={loadOpen}
            freeLocations={freeLocations}
            initialDestination={selectedLoc && !selectedLoc.is_transfer && !selectedLoc.pallet ? selectedLoc.code : null}
            onClose={() => setLoadOpen(false)}
            onStateChanged={refresh}
            onLoaded={(pallet, message) => {
              setLoadOpen(false);
              setSelected(pallet.location);
              setNotice({ message, severity: 'success' });
              refresh();
            }}
          />
          <UnloadDialog
            pallet={unloadTarget}
            onClose={() => setUnloadTarget(null)}
            onDone={(message, severity) => {
              setUnloadTarget(null);
              setNotice({ message, severity });
              refresh();
            }}
          />
        </>
      )}

      <Snackbar
        key={notice?.message}
        open={!!notice}
        autoHideDuration={6000}
        onClose={() => setNotice(null)}
        anchorOrigin={{ vertical: 'bottom', horizontal: 'center' }}
      >
        {notice ? (
          <Alert
            severity={notice.severity}
            variant="filled"
            onClose={() => setNotice(null)}
            data-testid="notice"
            sx={{ width: '100%' }}
          >
            {notice.message}
          </Alert>
        ) : undefined}
      </Snackbar>
    </Stack>
  );
}
