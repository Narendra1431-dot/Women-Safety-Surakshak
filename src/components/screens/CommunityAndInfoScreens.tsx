import {
  ArrowLeft,
  BookOpen,
  ChevronDown,
  ChevronUp,
  Clock,
  Flag,
  HelpCircle,
  Lightbulb,
  MapPin,
  Newspaper,
  Search,
  Send,
  ShieldAlert,
  ThumbsUp,
} from 'lucide-react';
import React, { useEffect, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ALL_CATEGORIES, APP_CONFIG } from '@/constants/config';
import {
  fetchRemoteCommunityPosts,
  interactWithRemoteCommunityPost,
  type RemoteCommunityPost,
} from '@/services/community/community-feed.service';
import {
  FAQS_DATA,
  LAWS_DATA,
  type Law,
  NEWS_DATA,
  SAFETY_TIPS_DATA,
} from '@/services/data.service';
import { useAuthStore } from '@/stores/auth.store';
import { useLocationStore } from '@/stores/location.store';
import { useSafetyStore } from '@/stores/safety.store';
import type { CommunityTab, PostType } from '@/types/community.types';
import { formatTimestamp, toMillis } from '@/utils/date.utils';
import { getLocationUrl } from '@/utils/location.utils';
import { matchesSearch } from '@/utils/search.utils';

export function CommunityScreen(): React.JSX.Element {
  const { t } = useTranslation();
  const profile = useAuthStore((s) => s.womenSafetyUser);
  const currentLocation = useLocationStore((s) => s.currentLocation);
  const posts = useSafetyStore((s) => s.communityPosts);
  const createPost = useSafetyStore((s) => s.createCommunityPost);
  const reportPost = useSafetyStore((s) => s.reportCommunityPost);

  const [tab, setTab] = useState<CommunityTab>('all_india');
  const [topicFilter, setTopicFilter] = useState<'all' | PostType>('all');
  const [content, setContent] = useState('');
  const [postType, setPostType] = useState<PostType>('text');
  const [isAnonymous, setIsAnonymous] = useState(false);
  const [includeLocation, setIncludeLocation] = useState(false);
  const [remotePosts, setRemotePosts] = useState<RemoteCommunityPost[]>([]);

  const userCity = profile?.city || 'Mumbai';
  const currentUserId = profile?.userId ?? 'guest_user';

  useEffect(() => {
    let active = true;
    void fetchRemoteCommunityPosts(currentUserId, { limit: 30 }).then((res) => {
      if (active && res.posts.length > 0) {
        setRemotePosts(res.posts);
      }
    });
    if (typeof EventSource !== 'undefined') {
      try {
        const es = new EventSource('/api/community/stream');
        es.addEventListener('new_post', (ev) => {
          try {
            const p = JSON.parse((ev as MessageEvent).data) as RemoteCommunityPost;
            if (!active || !p?.id) return;
            setRemotePosts((prev) =>
              prev.some((x) => x.id === p.id) ? prev : [p, ...prev].slice(0, 50),
            );
          } catch {
            // ignore
          }
        });
        es.addEventListener('post_updated', (ev) => {
          try {
            const patch = JSON.parse((ev as MessageEvent).data) as {
              id: string;
              helpfulCount: number;
              outdatedCount: number;
              reportCount: number;
              isHidden: boolean;
            };
            if (!active || !patch?.id) return;
            setRemotePosts((prev) =>
              prev
                .map((p) => (p.id === patch.id ? { ...p, ...patch } : p))
                .filter((p) => !(p as { isHidden?: boolean }).isHidden),
            );
          } catch {
            // ignore
          }
        });
        return () => {
          active = false;
          es.close();
        };
      } catch {
        // ignore SSE errors offline
      }
    }
    return () => {
      active = false;
    };
  }, [currentUserId]);

  const visiblePosts = useMemo(() => {
    return posts.filter((post) => {
      if (post.isHidden) return false;
      if (tab === 'city' && post.city.toLowerCase() !== userCity.toLowerCase()) return false;
      if (topicFilter !== 'all' && post.type !== topicFilter) return false;
      return true;
    });
  }, [posts, tab, topicFilter, userCity]);

  const handleSubmit = (e: React.FormEvent): void => {
    e.preventDefault();
    if (!content.trim()) return;
    createPost(profile?.userId ?? 'guest_user', profile?.name ?? 'Community Member', {
      content: content.slice(0, APP_CONFIG.COMMUNITY_POST_MAX_LENGTH),
      type: postType,
      isAnonymous,
      locationUrl:
        includeLocation && currentLocation
          ? getLocationUrl(currentLocation.latitude, currentLocation.longitude)
          : undefined,
      city: userCity,
      state: profile?.state || 'Maharashtra',
    });
    setContent('');
  };

  return (
    <div className="space-y-4 pb-6">
      <div>
        <h1 className="text-xl font-extrabold text-ink dark:text-off-white">
          {t('nav.community')}
        </h1>
        <p className="text-xs text-stone dark:text-dark-text-secondary">
          Peer safety updates • Auto-moderated at {APP_CONFIG.COMMUNITY_REPORT_HIDE_THRESHOLD}{' '}
          reports
        </p>
      </div>

      {/* City vs All India */}
      <div className="flex rounded-2xl border border-stone/15 bg-white p-1 dark:border-dark-border dark:bg-charcoal">
        <button
          type="button"
          onClick={() => setTab('city')}
          className={`flex-1 rounded-xl py-2 text-xs font-bold transition cursor-pointer ${
            tab === 'city'
              ? 'bg-shakti-purple text-white'
              : 'text-stone dark:text-dark-text-secondary'
          }`}
        >
          {userCity} Feed
        </button>
        <button
          type="button"
          onClick={() => setTab('all_india')}
          className={`flex-1 rounded-xl py-2 text-xs font-bold transition cursor-pointer ${
            tab === 'all_india'
              ? 'bg-shakti-purple text-white'
              : 'text-stone dark:text-dark-text-secondary'
          }`}
        >
          {t('ui.allIndia')}
        </button>
      </div>

      {/* Topic Filter */}
      <div className="flex flex-wrap gap-2">
        {(
          [
            ['all', 'All'],
            ['incident', 'Safety Alerts'],
            ['help_request', 'Help Requests'],
            ['text', 'Updates'],
          ] as const
        ).map(([key, label]) => (
          <button
            key={key}
            type="button"
            onClick={() => setTopicFilter(key)}
            className={`rounded-xl px-3 py-1.5 text-xs font-semibold cursor-pointer ${
              topicFilter === key
                ? 'bg-ink text-white dark:bg-off-white dark:text-ink'
                : 'border border-stone/20 bg-white text-stone dark:border-dark-border dark:bg-charcoal dark:text-dark-text-secondary'
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      {/* Compose Box */}
      <form
        onSubmit={handleSubmit}
        className="space-y-3 rounded-3xl border border-stone/15 bg-white p-4 dark:border-dark-border dark:bg-charcoal"
      >
        <textarea
          rows={2}
          maxLength={APP_CONFIG.COMMUNITY_POST_MAX_LENGTH}
          value={content}
          onChange={(e) => setContent(e.target.value)}
          placeholder="Share a safety alert, safe transit tip, or help request..."
          className="w-full rounded-xl border border-stone/20 bg-off-white px-3.5 py-2.5 text-sm dark:border-dark-border dark:bg-near-black dark:text-off-white"
        />
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-3 text-xs">
            <select
              value={postType}
              onChange={(e) => setPostType(e.target.value as PostType)}
              className="rounded-lg border border-stone/20 bg-off-white px-2.5 py-1.5 text-xs font-semibold dark:border-dark-border dark:bg-near-black dark:text-off-white"
            >
              <option value="text">{t('ui.postUpdate')}</option>
              <option value="incident">{t('ui.postSafetyAlert')}</option>
              <option value="help_request">{t('ui.postHelpRequest')}</option>
            </select>
            <label className="flex items-center gap-1.5 font-medium text-stone dark:text-dark-text-secondary">
              <input
                type="checkbox"
                checked={isAnonymous}
                onChange={(e) => setIsAnonymous(e.target.checked)}
                className="accent-shakti-purple"
              />
              Anonymous
            </label>
            <label className="flex items-center gap-1.5 font-medium text-stone dark:text-dark-text-secondary">
              <input
                type="checkbox"
                checked={includeLocation}
                onChange={(e) => setIncludeLocation(e.target.checked)}
                className="accent-shakti-purple"
              />
              {t('ui.attachGps')}
            </label>
          </div>
          <button
            type="submit"
            className="flex items-center gap-1.5 rounded-xl bg-shakti-purple px-4 py-2 text-xs font-bold text-white cursor-pointer"
          >
            <Send className="h-3.5 w-3.5" />
            Post
          </button>
        </div>
      </form>

      {/* Feed */}
      <div className="space-y-3">
        {remotePosts.map((rp) => (
          <div
            key={rp.id}
            data-testid={`remote-community-post-${rp.id}`}
            className="rounded-2xl border border-shakti-purple/25 bg-white p-4 dark:border-dark-border dark:bg-charcoal"
          >
            <div className="flex items-start justify-between gap-2">
              <div>
                <div className="flex items-center gap-2">
                  <span className="text-sm font-bold text-ink dark:text-off-white">
                    {rp.isAnonymous ? 'Anonymous' : rp.authorName}
                  </span>
                  <span className="rounded bg-shakti-purple/10 px-2 py-0.5 text-[10px] font-bold uppercase text-shakti-purple">
                    {rp.category.replace(/_/g, ' ')}
                  </span>
                </div>
                <p className="text-[11px] text-stone dark:text-dark-text-secondary">
                  {rp.approximateLocation} • {formatTimestamp(new Date(rp.serverTimestamp))}
                </p>
              </div>
              <button
                type="button"
                onClick={() => void interactWithRemoteCommunityPost(currentUserId, rp.id, 'report')}
                title="Report post"
                className="flex items-center gap-1 rounded-lg px-2 py-1 text-[11px] text-stone hover:bg-error-red/10 hover:text-error-red cursor-pointer"
              >
                <Flag className="h-3.5 w-3.5" />
                {rp.reportCount > 0 ? rp.reportCount : ''}
              </button>
            </div>
            <p className="mt-2 text-sm leading-relaxed text-ink dark:text-off-white">{rp.content}</p>
            <div className="mt-2.5 flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => void interactWithRemoteCommunityPost(currentUserId, rp.id, 'helpful')}
                className="inline-flex items-center gap-1 rounded-xl bg-off-white px-2.5 py-1 text-[11px] font-semibold text-ink dark:bg-near-black dark:text-off-white cursor-pointer"
              >
                <ThumbsUp className="h-3 w-3 text-forest-green" />
                {t('safetyWorkflow.helpful', 'Helpful')} ({rp.helpfulCount})
              </button>
              <button
                type="button"
                onClick={() => void interactWithRemoteCommunityPost(currentUserId, rp.id, 'outdated')}
                className="inline-flex items-center gap-1 rounded-xl bg-off-white px-2.5 py-1 text-[11px] font-semibold text-stone dark:bg-near-black dark:text-dark-text-secondary cursor-pointer"
              >
                <Clock className="h-3 w-3" />
                {t('safetyWorkflow.markOutdated', 'Outdated')} ({rp.outdatedCount})
              </button>
            </div>
          </div>
        ))}
        {visiblePosts.map((post) => {
          const millis = toMillis(post.createdAt) ?? Date.now();
          return (
            <div
              key={post.id}
              className="rounded-2xl border border-stone/15 bg-white p-4 dark:border-dark-border dark:bg-charcoal"
            >
              <div className="flex items-start justify-between gap-2">
                <div>
                  <div className="flex items-center gap-2">
                    <span className="text-sm font-bold text-ink dark:text-off-white">
                      {post.isAnonymous ? 'Anonymous' : post.authorName}
                    </span>
                    <span className="rounded bg-shakti-purple/10 px-2 py-0.5 text-[10px] font-bold uppercase text-shakti-purple">
                      {post.type.replace('_', ' ')}
                    </span>
                  </div>
                  <p className="text-[11px] text-stone dark:text-dark-text-secondary">
                    {post.city} • {formatTimestamp(new Date(millis))}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => reportPost(post.id)}
                  title="Report post"
                  className="flex items-center gap-1 rounded-lg px-2 py-1 text-[11px] text-stone hover:bg-error-red/10 hover:text-error-red cursor-pointer"
                >
                  <Flag className="h-3.5 w-3.5" />
                  {post.reportCount > 0 ? post.reportCount : ''}
                </button>
              </div>
              <p className="mt-2.5 text-sm leading-relaxed text-ink dark:text-off-white">
                {post.content}
              </p>
              {post.locationUrl && (
                <a
                  href={post.locationUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="mt-2 inline-flex items-center gap-1 text-xs font-semibold text-shakti-purple hover:underline"
                >
                  <MapPin className="h-3.5 w-3.5" />
                  {t('ui.viewSharedLocation')}
                </a>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}

export function InfoHubScreen(): React.JSX.Element {
  const { t } = useTranslation();
  const [section, setSection] = useState<'hub' | 'laws' | 'faqs' | 'tips' | 'news'>('hub');
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCategory, setSelectedCategory] = useState<string>(ALL_CATEGORIES);
  const [selectedLaw, setSelectedLaw] = useState<Law | null>(null);
  const [expandedFaqId, setExpandedFaqId] = useState<string | null>(null);

  const openSection = (target: 'laws' | 'faqs' | 'tips' | 'news'): void => {
    setSection(target);
    setSelectedCategory(ALL_CATEGORIES);
    setSearchQuery('');
    setSelectedLaw(null);
  };

  if (section === 'hub') {
    const cards = [
      {
        key: 'laws' as const,
        title: t('info.laws'),
        subtitle: t('info.lawsSubtitle'),
        icon: BookOpen,
        color: '#D4380D',
        count: `${LAWS_DATA.length} Articles`,
      },
      {
        key: 'faqs' as const,
        title: t('info.faq'),
        subtitle: t('info.faqSubtitle'),
        icon: HelpCircle,
        color: '#389E0D',
        count: `${FAQS_DATA.length} Answers`,
      },
      {
        key: 'tips' as const,
        title: t('info.tips'),
        subtitle: t('info.tipsSubtitle'),
        icon: Lightbulb,
        color: '#FA8C16',
        count: `${SAFETY_TIPS_DATA.length} Guides`,
      },
      {
        key: 'news' as const,
        title: t('info.news'),
        subtitle: t('info.newsSubtitle'),
        icon: Newspaper,
        color: '#722ED1',
        count: `${NEWS_DATA.length} Updates`,
      },
    ];

    return (
      <div className="space-y-4 pb-6">
        <div>
          <h1 className="text-xl font-extrabold text-ink dark:text-off-white">{t('nav.info')}</h1>
          <p className="text-xs text-stone dark:text-dark-text-secondary">
            Offline-capable Women&apos;s Legal Rights & Safety Resource Hub
          </p>
        </div>

        <div className="grid gap-3 sm:grid-cols-2">
          {cards.map((card) => {
            const Icon = card.icon;
            return (
              <button
                key={card.key}
                type="button"
                onClick={() => openSection(card.key)}
                className="flex items-start gap-4 rounded-3xl border border-stone/15 bg-white p-5 text-left transition hover:-translate-y-0.5 hover:shadow-md dark:border-dark-border dark:bg-charcoal cursor-pointer"
              >
                <span
                  className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl text-white"
                  style={{ backgroundColor: card.color }}
                >
                  <Icon className="h-6 w-6" />
                </span>
                <div>
                  <span className="text-[11px] font-bold uppercase tracking-wide text-stone dark:text-dark-text-secondary">
                    {card.count}
                  </span>
                  <h2 className="text-base font-bold text-ink dark:text-off-white">{card.title}</h2>
                  <p className="mt-1 text-xs text-stone dark:text-dark-text-secondary">
                    {card.subtitle}
                  </p>
                </div>
              </button>
            );
          })}
        </div>

        {/* Privacy Policy & Terms of Service (Play Store Readiness) */}
        <div
          data-testid="legal-privacy-terms-card"
          className="rounded-3xl border border-stone/15 bg-white p-5 space-y-2.5 dark:border-dark-border dark:bg-charcoal"
        >
          <h2 className="text-sm font-extrabold text-ink dark:text-off-white">
            {t('legal.title', 'Privacy Policy & Terms of Service')}
          </h2>
          <p className="text-xs leading-relaxed text-stone dark:text-dark-text-secondary">
            {t(
              'legal.privacySummary',
              'Surakshak collects GPS location, emergency contacts, battery status, and optional audio/incident evidence solely for your safety workflows with explicit consent. We never collect IMEI, IMSI, SIM serial, MAC address, or Advertising ID.',
            )}
          </p>
          <p className="text-xs leading-relaxed text-stone dark:text-dark-text-secondary">
            {t(
              'legal.termsSummary',
              'Emergency SOS, Nearby Help, and Safety Radar supplement — and do not replace — official emergency services (112). Automated SMS and calls depend on Android permissions and mobile network availability.',
            )}
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-4 pb-6">
      <div className="flex items-center gap-3">
        <button
          type="button"
          onClick={() => {
            if (selectedLaw) {
              setSelectedLaw(null);
            } else {
              setSection('hub');
            }
          }}
          className="rounded-xl border border-stone/20 bg-white p-2 dark:border-dark-border dark:bg-charcoal cursor-pointer"
        >
          <ArrowLeft className="h-5 w-5" />
        </button>
        <h1 className="text-xl font-extrabold text-ink dark:text-off-white">
          {selectedLaw
            ? selectedLaw.title
            : section === 'laws'
              ? t('info.laws')
              : section === 'faqs'
                ? t('info.faq')
                : section === 'tips'
                  ? t('info.tips')
                  : t('info.news')}
        </h1>
      </div>

      {selectedLaw ? (
        <div className="space-y-4 rounded-3xl border border-stone/15 bg-white p-6 dark:border-dark-border dark:bg-charcoal">
          <span className="inline-block rounded-lg bg-primary-red/10 px-2.5 py-1 text-xs font-bold text-primary-red">
            {selectedLaw.category}
          </span>
          <p className="text-sm font-semibold text-ink dark:text-off-white">
            {selectedLaw.shortDescription}
          </p>
          <p className="text-sm leading-relaxed text-stone dark:text-dark-text-secondary">
            {selectedLaw.fullContent}
          </p>
          <div className="flex flex-wrap gap-2 pt-2">
            {selectedLaw.tags.map((tag) => (
              <span
                key={tag}
                className="rounded-lg bg-off-white px-2.5 py-1 text-xs font-medium text-stone dark:bg-near-black dark:text-dark-text-secondary"
              >
                #{tag}
              </span>
            ))}
          </div>
        </div>
      ) : (
        <>
          {(section === 'laws' || section === 'faqs') && (
            <div className="relative">
              <Search className="absolute left-3.5 top-3 h-4 w-4 text-stone" />
              <input
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder={t('common.search')}
                className="w-full rounded-2xl border border-stone/20 bg-white py-2.5 pl-10 pr-4 text-sm dark:border-dark-border dark:bg-charcoal dark:text-off-white"
              />
            </div>
          )}

          {section === 'laws' && (
            <div className="space-y-3">
              {LAWS_DATA.filter(
                (law) =>
                  (selectedCategory === ALL_CATEGORIES || law.category === selectedCategory) &&
                  matchesSearch(searchQuery, [
                    law.title,
                    law.shortDescription,
                    law.category,
                    ...law.tags,
                  ]),
              ).map((law) => (
                <button
                  key={law.id}
                  type="button"
                  onClick={() => setSelectedLaw(law)}
                  className="w-full rounded-2xl border border-stone/15 bg-white p-4 text-left transition hover:border-primary-red/40 dark:border-dark-border dark:bg-charcoal cursor-pointer"
                >
                  <span className="text-[11px] font-bold uppercase text-primary-red">
                    {law.category}
                  </span>
                  <h3 className="mt-1 text-base font-bold text-ink dark:text-off-white">
                    {law.title}
                  </h3>
                  <p className="mt-1 text-xs text-stone dark:text-dark-text-secondary">
                    {law.shortDescription}
                  </p>
                </button>
              ))}
            </div>
          )}

          {section === 'faqs' && (
            <div className="space-y-2.5">
              {FAQS_DATA.filter((faq) =>
                matchesSearch(searchQuery, [faq.question, faq.answer, faq.category]),
              ).map((faq) => {
                const open = expandedFaqId === faq.id;
                return (
                  <div
                    key={faq.id}
                    className="rounded-2xl border border-stone/15 bg-white p-4 dark:border-dark-border dark:bg-charcoal"
                  >
                    <button
                      type="button"
                      onClick={() => setExpandedFaqId(open ? null : faq.id)}
                      className="flex w-full items-center justify-between gap-2 text-left cursor-pointer"
                    >
                      <span className="text-sm font-bold text-ink dark:text-off-white">
                        {faq.question}
                      </span>
                      {open ? (
                        <ChevronUp className="h-4 w-4 shrink-0 text-stone" />
                      ) : (
                        <ChevronDown className="h-4 w-4 shrink-0 text-stone" />
                      )}
                    </button>
                    {open && (
                      <p className="mt-2.5 text-xs leading-relaxed text-stone dark:text-dark-text-secondary">
                        {faq.answer}
                      </p>
                    )}
                  </div>
                );
              })}
            </div>
          )}

          {section === 'tips' && (
            <div className="space-y-3">
              {SAFETY_TIPS_DATA.map((tip) => (
                <div
                  key={tip.id}
                  className="rounded-2xl border border-stone/15 bg-white p-4 dark:border-dark-border dark:bg-charcoal"
                >
                  <span className="inline-block rounded bg-saffron/15 px-2 py-0.5 text-[10px] font-bold uppercase text-saffron">
                    {tip.category}
                  </span>
                  <h3 className="mt-1.5 text-sm font-bold text-ink dark:text-off-white">
                    {tip.title}
                  </h3>
                  <p className="mt-1 text-xs leading-relaxed text-stone dark:text-dark-text-secondary">
                    {tip.content}
                  </p>
                </div>
              ))}
            </div>
          )}

          {section === 'news' && (
            <div className="space-y-3">
              {NEWS_DATA.map((article) => (
                <div
                  key={article.id}
                  className="rounded-2xl border border-stone/15 bg-white p-4 dark:border-dark-border dark:bg-charcoal"
                >
                  <div className="flex items-center justify-between text-[11px]">
                    <span className="font-bold uppercase text-shakti-purple">
                      {article.category}
                    </span>
                    <span className="text-stone dark:text-dark-text-secondary">
                      {formatTimestamp(new Date(article.publishedAt))}
                    </span>
                  </div>
                  <h3 className="mt-1.5 text-base font-bold text-ink dark:text-off-white">
                    {article.title}
                  </h3>
                  <p className="mt-1 text-xs font-medium text-stone dark:text-dark-text-secondary">
                    {article.summary}
                  </p>
                  <p className="mt-2 text-xs leading-relaxed text-ink/85 dark:text-off-white/85">
                    {article.content}
                  </p>
                </div>
              ))}
            </div>
          )}
        </>
      )}
    </div>
  );
}
