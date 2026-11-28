import { useCallback, useEffect, useState } from 'react';
import {
  Alert,
  Card,
  Stack,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TablePagination,
  TableRow,
  TextField,
  ToggleButton,
  ToggleButtonGroup,
  Typography,
} from '@mui/material';
import { api, ApiError } from '../api/client';
import type { Page, Pallet } from '../api/types';
import { formatDateTime } from '../format';

type StatusFilter = 'stored' | 'unloaded' | 'all';
const hideOnMobile = { display: { xs: 'none', md: 'table-cell' } };

export default function PalletsPage() {
  const [status, setStatus] = useState<StatusFilter>('stored');
  const [query, setQuery] = useState('');
  const [debounced, setDebounced] = useState('');
  const [page, setPage] = useState(0);
  const [rowsPerPage, setRowsPerPage] = useState(25);
  const [data, setData] = useState<Page<Pallet> | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const t = window.setTimeout(() => setDebounced(query.trim()), 300);
    return () => window.clearTimeout(t);
  }, [query]);

  const load = useCallback(
    async (signal: AbortSignal) => {
      const params = new URLSearchParams({
        status,
        limit: String(rowsPerPage),
        offset: String(page * rowsPerPage),
        ordering: status === 'unloaded' ? '-loaded_at' : 'location',
      });
      if (debounced) params.set('q', debounced);
      try {
        setData(await api<Page<Pallet>>(`/api/pallets/?${params}`, { signal }));
        setError(null);
      } catch (err) {
        if ((err as Error).name !== 'AbortError') setError(err instanceof ApiError ? err.message : 'Failed to load pallets.');
      }
    },
    [status, debounced, page, rowsPerPage],
  );

  useEffect(() => {
    const ctrl = new AbortController();
    load(ctrl.signal);
    return () => ctrl.abort();
  }, [load]);

  return (
    <Stack spacing={2}>
      <Typography variant="h5" component="h1">
        Pallets
      </Typography>
      <Stack direction={{ xs: 'column', sm: 'row' }} spacing={2}>
        <ToggleButtonGroup
          exclusive
          size="small"
          value={status}
          onChange={(_, v: StatusFilter | null) => {
            if (v) {
              setStatus(v);
              setPage(0);
            }
          }}
          aria-label="Pallet status filter"
        >
          <ToggleButton value="stored">In stock</ToggleButton>
          <ToggleButton value="unloaded">Unloaded</ToggleButton>
          <ToggleButton value="all">All</ToggleButton>
        </ToggleButtonGroup>
        <TextField
          size="small"
          label="Search number, barcode, item or location"
          value={query}
          onChange={(e) => {
            setQuery(e.target.value);
            setPage(0);
          }}
          sx={{ flexGrow: 1, maxWidth: { sm: 420 } }}
        />
      </Stack>
      {error && <Alert severity="error">{error}</Alert>}
      <Card>
        <TableContainer>
          <Table size="small" aria-label="Pallets">
            <TableHead>
              <TableRow>
                <TableCell>Pallet</TableCell>
                <TableCell sx={hideOnMobile}>Barcode</TableCell>
                <TableCell>Item</TableCell>
                <TableCell align="right">Qty</TableCell>
                <TableCell>Location</TableCell>
                <TableCell sx={hideOnMobile}>Loaded</TableCell>
                <TableCell sx={hideOnMobile}>Unloaded</TableCell>
              </TableRow>
            </TableHead>
            <TableBody>
              {data?.results.map((p) => (
                <TableRow key={p.id} data-testid={`pallet-row-${p.pallet_number}`}>
                  <TableCell sx={{ fontWeight: 600 }}>{p.pallet_number}</TableCell>
                  <TableCell sx={hideOnMobile}>{p.barcode}</TableCell>
                  <TableCell>{p.item_name}</TableCell>
                  <TableCell align="right">{p.quantity}</TableCell>
                  <TableCell>{p.in_stock ? p.location : `${p.location} (left)`}</TableCell>
                  <TableCell sx={hideOnMobile}>
                    {formatDateTime(p.loaded_at)}
                    {p.loaded_by && ` · ${p.loaded_by}`}
                  </TableCell>
                  <TableCell sx={hideOnMobile}>
                    {p.unloaded_at ? `${formatDateTime(p.unloaded_at)}${p.unloaded_by ? ` · ${p.unloaded_by}` : ''}` : '—'}
                  </TableCell>
                </TableRow>
              ))}
              {data && data.results.length === 0 && (
                <TableRow>
                  <TableCell colSpan={7}>No pallets match.</TableCell>
                </TableRow>
              )}
            </TableBody>
          </Table>
        </TableContainer>
        <TablePagination
          component="div"
          count={data?.count ?? 0}
          page={page}
          onPageChange={(_, p) => setPage(p)}
          rowsPerPage={rowsPerPage}
          rowsPerPageOptions={[10, 25, 50]}
          onRowsPerPageChange={(e) => {
            setRowsPerPage(Number(e.target.value));
            setPage(0);
          }}
        />
      </Card>
    </Stack>
  );
}
