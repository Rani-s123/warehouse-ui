import { useCallback } from 'react';
import { Alert, Box, Card, CardContent, Chip, LinearProgress, Skeleton, Stack, Typography } from '@mui/material';
import { api } from '../api/client';
import type { Shuttle } from '../api/types';
import { formatDateTime } from '../format';
import { usePolling } from '../hooks/usePolling';

const STATUS_COLOR: Record<Shuttle['status'], 'success' | 'info' | 'warning' | 'error' | 'default'> = {
  IDLE: 'success',
  BUSY: 'info',
  CHARGING: 'warning',
  FAULT: 'error',
  MAINTENANCE: 'default',
};

export default function ShuttlePage() {
  const fetchShuttle = useCallback((signal: AbortSignal) => api<Shuttle>('/api/shuttle/', { signal }), []);
  const { data, error } = usePolling(fetchShuttle, 5000);
  const battery = data?.battery_percent ?? 0;

  return (
    <Stack spacing={2} sx={{ maxWidth: 560 }}>
      <Typography variant="h5" component="h1">
        Shuttle status
      </Typography>
      {error && <Alert severity="error">Could not load shuttle status: {error.message}</Alert>}
      <Card data-testid="shuttle-card">
        <CardContent>
          {!data ? (
            <Skeleton variant="rounded" height={140} />
          ) : (
            <Stack spacing={2}>
              <Box>
                <Typography variant="body2" color="text.secondary">
                  Identifier
                </Typography>
                <Typography variant="h6" data-testid="shuttle-identifier">
                  {data.identifier}
                </Typography>
              </Box>
              <Box>
                <Typography variant="body2" color="text.secondary" gutterBottom>
                  Status
                </Typography>
                <Chip label={data.status} color={STATUS_COLOR[data.status]} data-testid="shuttle-status" />
              </Box>
              <Box>
                <Typography variant="body2" color="text.secondary" gutterBottom>
                  Battery
                </Typography>
                <Stack direction="row" spacing={2} alignItems="center">
                  <LinearProgress
                    variant="determinate"
                    value={battery}
                    color={battery < 20 ? 'error' : battery < 50 ? 'warning' : 'success'}
                    sx={{ flexGrow: 1, height: 10, borderRadius: 5 }}
                    aria-label="Battery level"
                  />
                  <Typography fontWeight={600} data-testid="shuttle-battery">
                    {battery}%
                  </Typography>
                </Stack>
              </Box>
              <Typography variant="caption" color="text.secondary">
                Last changed {formatDateTime(data.updated_at)}. Values are read from the database; status editing and
                hardware telemetry are out of scope. Stock operations are refused while the shuttle is FAULT or
                MAINTENANCE.
              </Typography>
            </Stack>
          )}
        </CardContent>
      </Card>
    </Stack>
  );
}
