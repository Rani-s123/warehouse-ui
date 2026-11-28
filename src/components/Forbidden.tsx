import { Alert, Button, Stack } from '@mui/material';
import { Link } from 'react-router-dom';

export default function Forbidden() {
  return (
    <Stack spacing={2} sx={{ maxWidth: 520 }}>
      <Alert severity="warning" role="alert">
        Access denied: your role does not have permission to view this page.
      </Alert>
      <Button component={Link} to="/" variant="outlined" sx={{ alignSelf: 'flex-start' }}>
        Back to warehouse map
      </Button>
    </Stack>
  );
}
