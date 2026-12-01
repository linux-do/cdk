import {copyWebClaimLink} from '@/lib/runtime/browser';
import {Link, useGoBack} from '@/lib/runtime/navigation';
import {useState, useEffect} from 'react';
import {toast} from 'sonner';
import {Button} from '@/components/ui/button';
import {Badge} from '@/components/ui/badge';
import {
  CURRENCY_LABEL,
  DISTRIBUTION_MODE_NAMES,
  TRUST_LEVEL_OPTIONS,
} from '@/components/common/project';
import {
  ArrowLeftIcon,
  Copy,
  Clock,
  AlertCircle,
  Package,
  Loader2,
  CalendarRange,
  Hash,
} from 'lucide-react';
import ContentRender from '@/components/common/markdown/ContentRender';
import {ReportButton} from '@/components/common/receive/ReportButton';
import services from '@/lib/services';
import {BasicUserInfo} from '@/lib/services/core';
import {GetProjectResponseData} from '@/lib/services/project';
import {PendingPaymentData} from '@/lib/services/payment';
import {formatDate, formatDateTimeWithSeconds, copyToClipboard} from '@/lib/utils';
import {motion} from 'motion/react';
import {Separator} from '@/components/ui/separator';
/**
 * 计算时间剩余显示文本
 */
const getTimeRemainingText = (startTime: Date, currentTime: Date): string | null => {
  const diff = startTime.getTime() - currentTime.getTime();
  if (diff <= 0) return null;

  const days = Math.floor(diff / (1000 * 60 * 60 * 24));
  const hours = Math.floor((diff % (1000 * 60 * 60 * 24)) / (1000 * 60 * 60));
  const minutes = Math.floor((diff % (1000 * 60 * 60)) / (1000 * 60));
  const seconds = Math.floor((diff % (1000 * 60)) / 1000);

  if (days > 0) return `还剩${days}天${hours}小时`;
  if (hours > 0) return `还剩${hours}小时${minutes}分钟`;
  if (minutes > 0) return `还剩${minutes}分${seconds}秒`;
  return `还剩${seconds}秒`;
};

/**
 * 项目领取按钮组件的 Props 接口
 */
interface ReceiveButtonProps {
  project: GetProjectResponseData;
  user: BasicUserInfo | null;
  currentTime: Date;
  isCheckingPendingPayment: boolean;
  pendingPayment: PendingPaymentData | null;
  onCopyLink: () => void;
}

/**
 * 项目领取按钮组件
 */
const ReceiveButton = ({
  project,
  user,
  currentTime,
  isCheckingPendingPayment,
  pendingPayment,
  onCopyLink,
}: ReceiveButtonProps) => {
  const now = currentTime;
  const startTime = new Date(project.start_time);
  const endTime = new Date(project.end_time);
  const priceNum = Number(project.price || '0');
  const isPaid = priceNum > 0;

  if (now < startTime) {
    const timeRemaining = getTimeRemainingText(startTime, now);
    return (
      <Button
        disabled
        className="h-9 w-full cursor-not-allowed rounded-full bg-muted text-muted-foreground shadow-none"
      >
        <Clock className="w-4 h-4 mr-2" />
        时间未到 {timeRemaining ? `(${timeRemaining})` : ''}
      </Button>
    );
  }

  if (now > endTime) {
    return (
      <Button
        disabled
        className="h-9 w-full cursor-not-allowed rounded-full bg-muted text-muted-foreground shadow-none"
      >
        <AlertCircle className="w-4 h-4 mr-2" />
        项目已结束
      </Button>
    );
  }

  if (isPaid && project.available_items_count <= 0 && isCheckingPendingPayment) {
    return (
      <Button
        disabled
        className="h-9 w-full cursor-not-allowed rounded-full bg-muted text-muted-foreground shadow-none"
      >
        <Loader2 className="w-4 h-4 mr-2 animate-spin" />
        正在检查待支付订单
      </Button>
    );
  }

  if (pendingPayment?.has_pending && pendingPayment.pay_url) {
    return (
      <Button onClick={onCopyLink} className="h-9 w-full rounded-full shadow-none">
        <Copy className="w-4 h-4 mr-2" /> 复制网页续付链接（{pendingPayment.amount || priceNum}{' '}
        {CURRENCY_LABEL}）
      </Button>
    );
  }

  if (project.available_items_count <= 0) {
    return (
      <Button
        disabled
        className="h-9 w-full cursor-not-allowed rounded-full bg-muted text-muted-foreground shadow-none"
      >
        <Package className="w-4 h-4 mr-2" />
        库存已空
      </Button>
    );
  }

  if (!user || user.trust_level < project.minimum_trust_level) {
    return (
      <Button
        disabled
        className="h-9 w-full cursor-not-allowed rounded-full bg-muted text-muted-foreground shadow-none"
      >
        <AlertCircle className="w-4 h-4 mr-2" />
        信任等级不足
      </Button>
    );
  }

  if (project.is_completed) {
    return (
      <Button
        disabled
        className="h-9 w-full cursor-not-allowed rounded-full bg-muted text-muted-foreground shadow-none"
      >
        <Package className="w-4 h-4 mr-2" />
        项目已完成
      </Button>
    );
  }

  return (
    <Button
      onClick={onCopyLink}
      disabled={project.is_received}
      className="h-9 w-full rounded-full shadow-none"
    >
      <Copy className="w-4 h-4 mr-2" />
      {project.is_received ? '已领取' : '复制网页领取链接'}
      {isPaid && !project.is_received && `（${priceNum} ${CURRENCY_LABEL}）`}
    </Button>
  );
};

function ReceivedContentPanel({receivedContent}: {receivedContent: string}) {
  const contentItems = receivedContent.split('$\n*').filter(Boolean);

  return (
    <div className="space-y-2.5">
      <div className="text-[11px] font-medium text-muted-foreground">领取内容</div>
      <div className="space-y-2">
        {contentItems.map((item, index) => (
          <div
            key={index}
            className="flex min-w-0 items-center justify-between gap-2 rounded-[18px] bg-background/80 px-3 py-2.5"
          >
            <code className="block break-all text-[13px] font-semibold text-foreground">
              {item}
            </code>
            <Button
              variant="ghost"
              size="sm"
              className="ml-2 h-7 w-7 flex-shrink-0 rounded-full p-0"
              onClick={() => {
                const cleanContent = item.replace(/^[\u4e00-\u9fa5\w]+\d*:\s*/, '');
                copyToClipboard(cleanContent);
                toast.success('复制成功');
              }}
            >
              <Copy className="h-4 w-4 text-muted-foreground" />
            </Button>
          </div>
        ))}
      </div>
    </div>
  );
}

/**
 * ReceiveContent 组件的 Props 接口
 */
interface ReceiveContentProps {
  data: {
    project: GetProjectResponseData;
    user: BasicUserInfo | null;
    projectId: string;
  };
}

/**
 * 项目接收内容组件
 */
export function ReceiveContent({data}: ReceiveContentProps) {
  const {project, user, projectId} = data;
  const handleGoBack = useGoBack();
  const [currentTime, setCurrentTime] = useState(new Date());
  const {is_received: hasReceived, received_content: receivedContent} = project;
  const [pendingPayment, setPendingPayment] = useState<PendingPaymentData | null>(null);
  const [isCheckingPendingPayment, setIsCheckingPendingPayment] = useState(false);

  useEffect(() => {
    const timer = setInterval(() => setCurrentTime(new Date()), 1000);
    return () => clearInterval(timer);
  }, []);

  useEffect(() => {
    const isPaidProject = Number(project.price || '0') > 0;
    if (!projectId || !isPaidProject || hasReceived) {
      setPendingPayment(null);
      setIsCheckingPendingPayment(false);
      return;
    }

    let cancelled = false;
    setIsCheckingPendingPayment(true);
    services.payment.getPendingPaymentSafe(projectId).then((result) => {
      if (cancelled) return;
      setPendingPayment(result.success && result.data?.has_pending ? result.data : null);
      setIsCheckingPendingPayment(false);
    });

    return () => {
      cancelled = true;
    };
  }, [project.price, projectId, hasReceived]);

  const trustLevelConfig = TRUST_LEVEL_OPTIONS.find(
    (option) => option.value === project.minimum_trust_level,
  );
  const distributionModeName = DISTRIBUTION_MODE_NAMES[project.distribution_type] || '分发项目';
  const startTime = new Date(project.start_time);
  const endTime = new Date(project.end_time);
  const receivedCount = Math.max(project.total_items - project.available_items_count, 0);
  const projectContentItems = receivedContent?.split('$\n*').filter(Boolean) || [];
  const statusLabel = project.is_completed
    ? '已完成'
    : hasReceived
      ? '已领取'
      : currentTime < startTime
        ? '未开始'
        : currentTime > endTime
          ? '已结束'
          : project.available_items_count <= 0
            ? '已领完'
            : '进行中';
  const createdAtText = formatDate(project.created_at);
  const metaItems = [
    {
      label: '分发人',
      value: project.creator_nickname || project.creator_username,
      href: `https://linux.do/u/${project.creator_username}/summary`,
    },
    {
      label: '分发模式',
      value: distributionModeName,
    },
    {
      label: '社区分数',
      value: `${100 - project.risk_level}`,
    },
    {
      label: '信任等级',
      value: trustLevelConfig?.label || '无限制',
    },
    {
      label: '消耗 LDC',
      value: Number(project.price || '0') > 0 ? project.price || '0' : '免费',
    },
    {
      label: 'IP 规则',
      value: project.allow_same_ip ? '允许同 IP' : '限制同 IP',
    },
  ];

  const containerVariants = {
    hidden: {opacity: 0},
    visible: {
      opacity: 1,
      transition: {
        duration: 0.5,
        staggerChildren: 0.1,
        ease: 'easeOut',
      },
    },
  };

  const itemVariants = {
    hidden: {opacity: 0, y: 20},
    visible: {
      opacity: 1,
      y: 0,
      transition: {
        duration: 0.6,
        ease: 'easeOut',
      },
    },
  };

  const headerVariants = {
    hidden: {opacity: 0, y: 15},
    visible: {
      opacity: 1,
      y: 0,
      transition: {
        duration: 0.5,
        ease: 'easeOut',
      },
    },
  };

  return (
    <motion.div
      className="mx-auto max-w-5xl space-y-6"
      initial="hidden"
      animate="visible"
      variants={containerVariants}
    >
      <motion.div className="flex items-center justify-between" variants={headerVariants}>
        <Button
          variant="ghost"
          size="sm"
          onClick={handleGoBack}
          className="-ml-2 text-muted-foreground"
        >
          <ArrowLeftIcon className="h-4 w-4" />
          返回
        </Button>
      </motion.div>

      <motion.div
        className="grid gap-6 lg:grid-cols-[minmax(0,2fr)_minmax(300px,1fr)]"
        variants={itemVariants}
      >
        <div className="min-w-0 space-y-4">
          <div className="space-y-3">
            <div className="space-y-2">
              <div className="text-[26px] font-bold tracking-tight text-foreground sm:text-[30px]">
                {project.name}
              </div>
              <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-muted-foreground">
                <span>共 {project.total_items} 项内容</span>
                <span className="text-muted-foreground/50">/</span>
                <span>剩余 {project.available_items_count} 项</span>
                <span className="text-muted-foreground/50">/</span>
                <span>创建于 {createdAtText}</span>
              </div>
            </div>

            <div className="flex flex-wrap gap-1.5">
              {project.tags && project.tags.length > 0 ? (
                project.tags.slice(0, 10).map((tag) => (
                  <Badge
                    key={tag}
                    variant="secondary"
                    className="h-5 rounded-full px-2 text-[10px] font-medium"
                  >
                    <Hash className="mr-1 size-3" />
                    {tag}
                  </Badge>
                ))
              ) : (
                <Badge
                  variant="secondary"
                  className="h-5 rounded-full px-2 text-[10px] font-medium"
                >
                  <Hash className="mr-1 size-3" />
                  无标签
                </Badge>
              )}
            </div>
          </div>

          <div className="space-y-2 border-y border-black/6 py-3 dark:border-white/[0.06]">
            <div className="text-[11px] font-medium tracking-wide text-muted-foreground">
              项目摘要
            </div>
            <div className="grid gap-x-8 gap-y-2 sm:grid-cols-2">
              {metaItems.map((item) => {
                const content = (
                  <div className="grid grid-cols-[72px_minmax(0,1fr)] items-baseline gap-3 py-1">
                    <div className="text-[11px] font-medium tracking-wide text-muted-foreground">
                      {item.label}
                    </div>
                    <div className="min-w-0 text-[14px] font-semibold leading-5 text-foreground">
                      <span className="block truncate">
                        {item.value}
                        {item.label === '消耗 LDC' && item.value !== '免费'
                          ? ` ${CURRENCY_LABEL}`
                          : ''}
                      </span>
                    </div>
                  </div>
                );

                return item.href ? (
                  <Link
                    key={item.label}
                    href={item.href}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="block min-w-0 transition-colors hover:text-foreground"
                  >
                    {content}
                  </Link>
                ) : (
                  <div key={item.label} className="min-w-0">
                    {content}
                  </div>
                );
              })}
            </div>
          </div>

          <div className="space-y-2">
            <div className="text-[11px] font-medium tracking-wide text-muted-foreground">
              项目内容
            </div>
            {projectContentItems.length > 0 ? (
              <div className="space-y-2">
                {projectContentItems.map((item, index) => (
                  <div
                    key={`${item}-${index}`}
                    className="rounded-[16px] bg-muted/55 px-3 py-2 text-[13px] font-medium text-foreground"
                  >
                    {item}
                  </div>
                ))}
              </div>
            ) : (
              <div className="rounded-[16px] bg-muted/45 px-3 py-2 text-[13px] font-medium text-muted-foreground">
                请先领取 CDK
              </div>
            )}
          </div>

          <div className="h-px w-full bg-black/6 dark:bg-white/[0.06]" />

          <div className="space-y-2">
            <div className="text-[11px] font-medium tracking-wide text-muted-foreground">
              项目描述
            </div>
            <ContentRender
              content={project.description || '暂无项目描述'}
              className="markdown-content text-[14px] leading-6 text-foreground/90"
            />
          </div>
        </div>

        <div className="lg:sticky lg:top-6 lg:self-start">
          <div className="space-y-4">
            <div className="space-y-4 rounded-[22px] bg-muted/70 p-4 sm:p-5">
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <div className="text-[11px] font-medium text-muted-foreground">领取状态</div>
                  <div className="mt-1 text-3xl font-semibold tracking-tight text-foreground">
                    {receivedCount} / {project.total_items}
                  </div>
                  <div className="mt-1 text-xs text-muted-foreground">
                    已领取 {receivedCount} 项，共 {project.total_items} 项
                  </div>
                </div>
                <Badge
                  variant="secondary"
                  className="h-6 rounded-full px-2.5 text-[11px] font-medium"
                >
                  <CalendarRange className="mr-1 size-3.5" />
                  {statusLabel}
                </Badge>
              </div>
              <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-1">
                <div className="rounded-[18px] bg-background/80 px-3 py-2.5">
                  <div className="text-[11px] font-medium text-muted-foreground">开始时间</div>
                  <div className="mt-1 text-xs font-medium text-foreground">
                    {formatDateTimeWithSeconds(project.start_time)}
                  </div>
                </div>
                <div className="rounded-[18px] bg-background/80 px-3 py-2.5">
                  <div className="text-[11px] font-medium text-muted-foreground">结束时间</div>
                  <div className="mt-1 text-xs font-medium text-foreground">
                    {formatDateTimeWithSeconds(project.end_time)}
                  </div>
                </div>
              </div>

              <Separator className="bg-black/6 dark:bg-white/[0.06]" />

              {receivedContent ? (
                <ReceivedContentPanel receivedContent={receivedContent} />
              ) : (
                <div className="space-y-2.5">
                  <div className="text-[11px] font-medium text-muted-foreground">领取操作</div>
                  <ReceiveButton
                    project={project}
                    user={user}
                    currentTime={currentTime}
                    isCheckingPendingPayment={isCheckingPendingPayment}
                    pendingPayment={pendingPayment}
                    onCopyLink={() => copyWebClaimLink(projectId)}
                  />
                </div>
              )}

              <div className="flex justify-end pt-1">
                <ReportButton
                  projectId={projectId}
                  user={user}
                  hasReported={false}
                  variant="text"
                />
              </div>
            </div>
          </div>
        </div>
      </motion.div>
    </motion.div>
  );
}
