import type {ReactNode} from 'react';
import {AlertCircle, LoaderCircle} from 'lucide-react';
import {Button} from '@/components/ui/button';
import {Card, CardContent} from '@/components/ui/card';

export function LoadingState({message = '正在加载…'}: {message?: string}) {
  return (
    <div
      className="flex items-center justify-center gap-2 py-12 text-sm text-muted-foreground"
      role="status"
    >
      <LoaderCircle className="size-4 motion-safe:animate-spin" /> {message}
    </div>
  );
}

export function ErrorState({message, retry}: {message: string; retry?: () => void}) {
  return (
    <Card className="py-5">
      <CardContent className="flex flex-col items-center gap-3 text-center">
        <AlertCircle className="size-6 text-destructive" />
        <p className="text-sm text-muted-foreground" role="alert">
          {message}
        </p>
        {retry && (
          <Button variant="outline" size="sm" onClick={retry}>
            重试
          </Button>
        )}
      </CardContent>
    </Card>
  );
}

export function EmptyState({
  icon,
  title,
  description,
  action,
}: {
  icon: ReactNode;
  title: string;
  description: string;
  action?: ReactNode;
}) {
  return (
    <div className="flex min-h-44 flex-col items-center justify-center gap-2 rounded-xl border border-dashed px-5 py-8 text-center">
      <div className="mb-1 flex size-12 items-center justify-center rounded-full bg-muted text-muted-foreground">
        {icon}
      </div>
      <h3 className="font-medium">{title}</h3>
      <p className="max-w-xs text-sm text-muted-foreground">{description}</p>
      {action && <div className="mt-2">{action}</div>}
    </div>
  );
}

export function FieldError({message}: {message: string}) {
  return (
    <p role="alert" className="rounded-lg bg-destructive/10 px-3 py-2 text-sm text-destructive">
      {message}
    </p>
  );
}
