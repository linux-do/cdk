import {ManagementBar} from '@/components/common/layout/ManagementBar';

export default function ProjectLayout({children}: {children: React.ReactNode}) {
  return (
    <div className="mx-auto w-full max-w-7xl px-3 pt-2 pb-20 sm:px-5 lg:px-8">
      <div className="@container/main min-w-0 pt-4 sm:pt-5">{children}</div>
      <ManagementBar />
    </div>
  );
}
