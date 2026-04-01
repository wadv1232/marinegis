'use client';

import { useEffect, useState } from 'react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { ScrollArea } from '@/components/ui/scroll-area';
import { Separator } from '@/components/ui/separator';
import {
  X,
  MapPin,
  ExternalLink,
  Clock,
  Globe,
  AlertTriangle,
  Shield,
  Calendar,
  Navigation,
  Copy,
  Check,
  Anchor,
  Loader2,
} from 'lucide-react';
import {
  MaritimeNotice,
  NOTICE_TYPES,
  SEVERITY_LEVELS,
  getSeverityColor,
  getSeverityLabel,
  getNoticeTypeLabel,
} from './types';

interface NoticeDetailPanelProps {
  noticeId: string | null;
  onClose: () => void;
  onLocateOnMap: (notice: MaritimeNotice) => void;
  onNoticeUpdate?: () => void;
}

export function NoticeDetailPanel({
  noticeId,
  onClose,
  onLocateOnMap,
}: NoticeDetailPanelProps) {
  const [notice, setNotice] = useState<MaritimeNotice | null>(null);
  const [loading, setLoading] = useState(false);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (!noticeId) {
      setNotice(null);
      return;
    }

    const fetchNotice = async () => {
      setLoading(true);
      try {
        const res = await fetch(`/api/maritime/notices/${noticeId}`);
        if (res.ok) {
          const data = await res.json();
          setNotice(data.notice || null);
        } else {
          setNotice(null);
        }
      } catch {
        setNotice(null);
      } finally {
        setLoading(false);
      }
    };

    fetchNotice();
  }, [noticeId]);

  const handleCopyReference = () => {
    if (notice?.referenceId) {
      navigator.clipboard.writeText(notice.referenceId);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    }
  };

  if (!noticeId) return null;

  const severityColor = getSeverityColor(notice?.severity || 'info');
  const severityLabel = getSeverityLabel(notice?.severity || 'info');
  const noticeTypeLabel = getNoticeTypeLabel(notice?.noticeType || '');
  const hasCoords =
    notice?.latitude !== null &&
    notice?.longitude !== null &&
    notice?.latitude !== undefined &&
    notice?.longitude !== undefined;

  return (
    <div className="absolute inset-0 z-20 bg-gray-900/98 backdrop-blur-sm flex flex-col animate-in slide-in-from-right duration-200">
      {/* Header */}
      <div className="flex items-center justify-between px-4 py-3 border-b border-gray-700/60">
        <div className="flex items-center gap-2">
          <div
            className="h-2 w-2 rounded-full"
            style={{ backgroundColor: severityColor }}
          />
          <span className="text-xs font-medium text-gray-400">通告详情</span>
        </div>
        <Button
          variant="ghost"
          size="icon"
          onClick={onClose}
          className="text-gray-400 hover:text-gray-200 hover:bg-gray-800 h-8 w-8"
        >
          <X className="h-4 w-4" />
        </Button>
      </div>

      {/* Content */}
      {loading ? (
        <div className="flex-1 flex items-center justify-center">
          <div className="flex flex-col items-center gap-3">
            <Loader2 className="h-6 w-6 text-cyan-400 animate-spin" />
            <span className="text-xs text-gray-400">加载通告详情...</span>
          </div>
        </div>
      ) : notice ? (
        <ScrollArea className="flex-1">
          <div className="p-4 space-y-4">
            {/* Title */}
            <div>
              <h2 className="text-base font-semibold text-gray-100 leading-snug mb-2">
                {notice.title}
              </h2>
              <div className="flex items-center gap-2 flex-wrap">
                <Badge
                  className="text-[10px] px-2 py-0.5 border"
                  style={{
                    backgroundColor: `${severityColor}15`,
                    color: severityColor,
                    borderColor: `${severityColor}30`,
                  }}
                >
                  {severityLabel}
                </Badge>
                <Badge
                  variant="outline"
                  className="text-[10px] px-2 py-0.5 border-gray-600 text-gray-300"
                >
                  {noticeTypeLabel}
                </Badge>
                <Badge
                  variant="outline"
                  className="text-[10px] px-2 py-0.5 border-gray-600 text-gray-300"
                >
                  {notice.status === 'active' ? '有效' : notice.status}
                </Badge>
              </div>
            </div>

            <Separator className="bg-gray-700/40" />

            {/* Summary */}
            {notice.summary && (
              <div>
                <h3 className="text-xs font-medium text-gray-400 mb-1.5">摘要</h3>
                <p className="text-sm text-gray-300 leading-relaxed">
                  {notice.summary}
                </p>
              </div>
            )}

            {/* Content */}
            {notice.content && notice.content !== notice.summary && (
              <div>
                <h3 className="text-xs font-medium text-gray-400 mb-1.5">详细内容</h3>
                <div className="text-sm text-gray-300 leading-relaxed whitespace-pre-wrap bg-gray-800/50 rounded-lg p-3 border border-gray-700/30">
                  {notice.content}
                </div>
              </div>
            )}

            <Separator className="bg-gray-700/40" />

            {/* Geographic Info */}
            <div>
              <h3 className="text-xs font-medium text-gray-400 mb-2 flex items-center gap-1.5">
                <Navigation className="h-3.5 w-3.5" />
                地理信息
              </h3>
              <div className="grid grid-cols-2 gap-2">
                {hasCoords && (
                  <div className="bg-gray-800/50 rounded-lg px-3 py-2 col-span-2">
                    <div className="text-[10px] text-gray-500 mb-0.5">坐标</div>
                    <div className="text-xs text-gray-200 font-mono">
                      {notice.latitude!.toFixed(4)}°{' '}
                      {notice.latitude! >= 0 ? 'N' : 'S'},{' '}
                      {notice.longitude!.toFixed(4)}°{' '}
                      {notice.longitude! >= 0 ? 'E' : 'W'}
                    </div>
                  </div>
                )}
                {notice.seaArea && (
                  <div className="bg-gray-800/50 rounded-lg px-3 py-2">
                    <div className="text-[10px] text-gray-500 mb-0.5">海域</div>
                    <div className="text-xs text-gray-200 flex items-center gap-1">
                      <Anchor className="h-3 w-3 text-cyan-400" />
                      {notice.seaArea}
                    </div>
                  </div>
                )}
                {notice.region && (
                  <div className="bg-gray-800/50 rounded-lg px-3 py-2">
                    <div className="text-[10px] text-gray-500 mb-0.5">区域</div>
                    <div className="text-xs text-gray-200">{notice.region}</div>
                  </div>
                )}
                {notice.country && (
                  <div className="bg-gray-800/50 rounded-lg px-3 py-2">
                    <div className="text-[10px] text-gray-500 mb-0.5">国家</div>
                    <div className="text-xs text-gray-200 flex items-center gap-1">
                      <Globe className="h-3 w-3" />
                      {notice.country}
                    </div>
                  </div>
                )}
                {notice.subRegion && (
                  <div className="bg-gray-800/50 rounded-lg px-3 py-2">
                    <div className="text-[10px] text-gray-500 mb-0.5">子区域</div>
                    <div className="text-xs text-gray-200">{notice.subRegion}</div>
                  </div>
                )}
              </div>
              {hasCoords && (
                <Button
                  variant="outline"
                  size="sm"
                  className="w-full mt-2 h-7 text-xs border-cyan-500/30 text-cyan-400 hover:bg-cyan-500/10 gap-1.5"
                  onClick={() => onLocateOnMap(notice)}
                >
                  <MapPin className="h-3 w-3" />
                  在地图上定位
                </Button>
              )}
            </div>

            <Separator className="bg-gray-700/40" />

            {/* Time & Validity */}
            <div>
              <h3 className="text-xs font-medium text-gray-400 mb-2 flex items-center gap-1.5">
                <Calendar className="h-3.5 w-3.5" />
                时间与有效期
              </h3>
              <div className="grid grid-cols-2 gap-2">
                <div className="bg-gray-800/50 rounded-lg px-3 py-2">
                  <div className="text-[10px] text-gray-500 mb-0.5">发布时间</div>
                  <div className="text-xs text-gray-200">
                    {notice.publishedAt
                      ? new Date(notice.publishedAt).toLocaleString('zh-CN', {
                          year: 'numeric',
                          month: '2-digit',
                          day: '2-digit',
                          hour: '2-digit',
                          minute: '2-digit',
                        })
                      : '未知'}
                  </div>
                </div>
                <div className="bg-gray-800/50 rounded-lg px-3 py-2">
                  <div className="text-[10px] text-gray-500 mb-0.5">获取时间</div>
                  <div className="text-xs text-gray-200">
                    {new Date(notice.fetchedAt).toLocaleString('zh-CN', {
                      year: 'numeric',
                      month: '2-digit',
                      day: '2-digit',
                      hour: '2-digit',
                      minute: '2-digit',
                    })}
                  </div>
                </div>
                {notice.validFrom && (
                  <div className="bg-gray-800/50 rounded-lg px-3 py-2">
                    <div className="text-[10px] text-gray-500 mb-0.5">生效时间</div>
                    <div className="text-xs text-gray-200">
                      {new Date(notice.validFrom).toLocaleString('zh-CN', {
                        year: 'numeric',
                        month: '2-digit',
                        day: '2-digit',
                      })}
                    </div>
                  </div>
                )}
                {notice.validTo && (
                  <div className="bg-gray-800/50 rounded-lg px-3 py-2">
                    <div className="text-[10px] text-gray-500 mb-0.5">失效时间</div>
                    <div className="text-xs text-gray-200">
                      {new Date(notice.validTo).toLocaleString('zh-CN', {
                        year: 'numeric',
                        month: '2-digit',
                        day: '2-digit',
                      })}
                    </div>
                  </div>
                )}
              </div>
            </div>

            <Separator className="bg-gray-700/40" />

            {/* Source & Reference */}
            <div>
              <h3 className="text-xs font-medium text-gray-400 mb-2">来源与引用</h3>
              <div className="space-y-2">
                <div className="bg-gray-800/50 rounded-lg px-3 py-2">
                  <div className="text-[10px] text-gray-500 mb-0.5">数据来源</div>
                  <div className="text-xs text-gray-200">{notice.sourceName || '未知'}</div>
                </div>
                {notice.referenceId && (
                  <div className="bg-gray-800/50 rounded-lg px-3 py-2">
                    <div className="flex items-center justify-between mb-0.5">
                      <span className="text-[10px] text-gray-500">参考编号</span>
                      <button
                        type="button"
                        onClick={handleCopyReference}
                        className="text-[10px] text-gray-500 hover:text-gray-300 transition-colors flex items-center gap-0.5"
                      >
                        {copied ? (
                          <>
                            <Check className="h-2.5 w-2.5 text-green-400" />
                            <span className="text-green-400">已复制</span>
                          </>
                        ) : (
                          <>
                            <Copy className="h-2.5 w-2.5" />
                            复制
                          </>
                        )}
                      </button>
                    </div>
                    <div className="text-xs text-gray-200 font-mono">{notice.referenceId}</div>
                  </div>
                )}
                {notice.sourceUrl && (
                  <a
                    href={notice.sourceUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="flex items-center gap-1.5 text-xs text-cyan-400 hover:text-cyan-300 transition-colors"
                  >
                    <ExternalLink className="h-3 w-3" />
                    查看原始来源
                  </a>
                )}
              </div>
            </div>

            {/* Confidence & Verification */}
            <div className="flex items-center gap-4 text-[10px] text-gray-500 pb-2">
              <span className="flex items-center gap-1">
                <Shield className="h-3 w-3" />
                置信度: {Math.round((notice.confidence || 0) * 100)}%
              </span>
              {notice.isVerified && (
                <span className="flex items-center gap-1 text-emerald-400">
                  <Check className="h-3 w-3" />
                  已验证
                </span>
              )}
            </div>
          </div>
        </ScrollArea>
      ) : (
        <div className="flex-1 flex items-center justify-center">
          <div className="text-center">
            <AlertTriangle className="h-8 w-8 text-gray-600 mx-auto mb-2" />
            <p className="text-sm text-gray-400">未找到通告信息</p>
          </div>
        </div>
      )}
    </div>
  );
}
