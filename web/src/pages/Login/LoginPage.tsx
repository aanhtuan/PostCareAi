import {
  Alert,
  Button,
  Center,
  Group,
  Paper,
  PasswordInput,
  Stack,
  Text,
  TextInput,
  Title,
} from '@mantine/core';
import {
  IconAlertCircle,
  IconHeartbeat,
  IconLock,
  IconLogin2,
  IconUser,
} from '@tabler/icons-react';
import { useState, type FormEvent } from 'react';
import { Navigate } from 'react-router';

import { ApiError } from '../../api/client';
import { useAuth } from '../../auth/useAuth';
import { vi } from '../../i18n/vi';

export function LoginPage() {
  const { user, login } = useAuth();
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  if (user) return <Navigate to="/" replace />;

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      await login(username, password);
    } catch (err) {
      setError(
        err instanceof ApiError && err.status === 401
          ? vi.auth.invalid
          : err instanceof ApiError
            ? err.message
            : vi.common.genericError,
      );
    } finally {
      setBusy(false);
    }
  };

  return (
    <Center mih="100vh" p="md" className="pc-login-bg">
      <Paper withBorder radius="xl" shadow="sm" p={{ base: 'lg', sm: 40 }} w={420} maw="100%">
        <form onSubmit={submit}>
          <Stack gap="lg">
            <Group gap="sm" wrap="nowrap">
              <span
                className="pc-tile"
                data-tone="brand"
                style={{ width: 44, height: 44 }}
                aria-hidden
              >
                <IconHeartbeat size={26} stroke={1.75} />
              </span>
              <div>
                <Text fw={700} size="xl" lh={1.2}>
                  {vi.app.name}
                </Text>
                <Text c="dimmed" size="sm">
                  {vi.app.tagline}
                </Text>
              </div>
            </Group>
            <Title order={3}>{vi.auth.title}</Title>
            {error && (
              <Alert color="red" variant="light" icon={<IconAlertCircle size={20} stroke={1.75} />}>
                {error}
              </Alert>
            )}
            <TextInput
              label={vi.auth.username}
              value={username}
              onChange={(e) => setUsername(e.currentTarget.value)}
              autoComplete="username"
              leftSection={<IconUser size={18} stroke={1.75} />}
              size="md"
              required
            />
            <PasswordInput
              label={vi.auth.password}
              value={password}
              onChange={(e) => setPassword(e.currentTarget.value)}
              autoComplete="current-password"
              leftSection={<IconLock size={18} stroke={1.75} />}
              size="md"
              required
            />
            <Button
              type="submit"
              size="md"
              loading={busy}
              leftSection={<IconLogin2 size={18} stroke={1.75} />}
            >
              {vi.auth.submit}
            </Button>
          </Stack>
        </form>
      </Paper>
    </Center>
  );
}
