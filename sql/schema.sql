-- ふるよに徹底攻略（よに徹） MySQL 8.0+ スキーマ定義
-- 設計書 docs/design-doc-v1.md 第6章に基づく

SET NAMES utf8mb4;

-- ============================================================
-- 1. マスタ系
-- ============================================================

CREATE TABLE IF NOT EXISTS seasons (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  code VARCHAR(64) NOT NULL,
  name VARCHAR(128) NOT NULL,
  starts_on DATE NOT NULL,
  is_current BOOLEAN NOT NULL DEFAULT FALSE,
  is_unreleased BOOLEAN NOT NULL DEFAULT FALSE,
  UNIQUE KEY uq_seasons_code (code)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS megami (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  slug VARCHAR(64) NOT NULL,
  name VARCHAR(64) NOT NULL,
  sort_order INT NOT NULL DEFAULT 0,
  keyword_ability VARCHAR(128) NULL,
  UNIQUE KEY uq_megami_slug (slug),
  INDEX idx_megami_sort (sort_order)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS megami_variants (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  megami_id BIGINT UNSIGNED NOT NULL,
  slug VARCHAR(64) NOT NULL,
  variant_type ENUM('origin', 'origin1', 'origin2', 'origin3', 'another1', 'another2', 'another3') NOT NULL DEFAULT 'origin',
  title VARCHAR(128) NULL,
  weapon VARCHAR(64) NULL,
  role_label VARCHAR(128) NULL,
  difficulty VARCHAR(32) NULL,
  set_name VARCHAR(128) NULL,
  pool_series ENUM('re', 'shinmaku') NOT NULL DEFAULT 're',
  released_season_id BIGINT UNSIGNED NULL,
  lore_intro TEXT NULL,
  tarot_image_path VARCHAR(255) NULL,
  sd_image_path VARCHAR(255) NULL,
  status ENUM('active', 'lore_only') NOT NULL DEFAULT 'active',
  UNIQUE KEY uq_megami_variants_slug (slug),
  INDEX idx_variants_megami (megami_id),
  CONSTRAINT fk_variants_megami FOREIGN KEY (megami_id) REFERENCES megami(id) ON DELETE CASCADE,
  CONSTRAINT fk_variants_season FOREIGN KEY (released_season_id) REFERENCES seasons(id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ============================================================
-- 2. カード系
-- ============================================================

CREATE TABLE IF NOT EXISTS cards (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  slug VARCHAR(96) NOT NULL,
  variant_id BIGINT UNSIGNED NOT NULL,
  slot VARCHAR(16) NOT NULL,
  season_id BIGINT UNSIGNED NOT NULL,
  pool_series ENUM('re', 'shinmaku') NOT NULL DEFAULT 're',
  name VARCHAR(128) NOT NULL,
  reading VARCHAR(128) NULL,
  kind ENUM('normal', 'trump', 'other', 'object') NOT NULL,
  is_extra BOOLEAN NOT NULL DEFAULT FALSE,
  obtain_from VARCHAR(128) NULL,
  card_type ENUM('attack', 'action', 'grant', 'variable', 'other') NOT NULL,
  subtypes JSON NOT NULL,
  ranges JSON NULL,
  range_min TINYINT NULL,
  range_max TINYINT NULL,
  aura_damage TINYINT NULL,
  life_damage TINYINT NULL,
  flare_cost TINYINT NULL,
  recharge_condition VARCHAR(128) NULL,
  charge_cost TINYINT NULL,
  effect_text TEXT NOT NULL,
  source_ref VARCHAR(255) NULL,
  image_path VARCHAR(255) NULL,
  UNIQUE KEY uq_cards_version (slug, season_id, pool_series),
  INDEX idx_cards_slug (slug),
  INDEX idx_cards_variant (variant_id),
  INDEX idx_cards_range (range_min, range_max),
  INDEX idx_cards_season_pool (season_id, pool_series),
  CONSTRAINT fk_cards_variant FOREIGN KEY (variant_id) REFERENCES megami_variants(id) ON DELETE CASCADE,
  CONSTRAINT fk_cards_season FOREIGN KEY (season_id) REFERENCES seasons(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS card_version_modes (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  card_version_id BIGINT UNSIGNED NOT NULL,
  mode VARCHAR(32) NOT NULL,
  mode_label VARCHAR(64) NOT NULL,
  sort_order TINYINT UNSIGNED NOT NULL DEFAULT 0,
  card_type ENUM('attack', 'action', 'grant', 'variable', 'other') NULL,
  subtypes JSON NULL,
  ranges JSON NULL,
  range_min TINYINT NULL,
  range_max TINYINT NULL,
  aura_damage TINYINT NULL,
  life_damage TINYINT NULL,
  charge_cost TINYINT NULL,
  effect_text TEXT NOT NULL,
  UNIQUE KEY uq_cvm_version_mode (card_version_id, mode),
  INDEX idx_cvm_version (card_version_id),
  CONSTRAINT fk_cvm_version FOREIGN KEY (card_version_id) REFERENCES cards(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS card_bans (
  card_slug VARCHAR(96) NOT NULL,
  season_id BIGINT UNSIGNED NOT NULL,
  format ENUM('kigen', 'kanzen', 'koten') NOT NULL,
  reason VARCHAR(255) NULL,
  PRIMARY KEY (card_slug, season_id, format),
  CONSTRAINT fk_bans_season FOREIGN KEY (season_id) REFERENCES seasons(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS tags (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  category ENUM('condition', 'effect', 'after_attack', 'property', 'unique', 'style') NOT NULL,
  code VARCHAR(64) NOT NULL,
  parent_code VARCHAR(64) NULL,
  name VARCHAR(128) NOT NULL,
  description VARCHAR(255) NULL,
  UNIQUE KEY uq_tags_code (code),
  INDEX idx_tags_category (category),
  INDEX idx_tags_parent (parent_code)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS card_version_tags (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  card_version_id BIGINT UNSIGNED NOT NULL,
  tag_id BIGINT UNSIGNED NOT NULL,
  mode VARCHAR(32) NOT NULL DEFAULT '',
  params JSON NULL,
  timing ENUM('before_attack', 'on_attack', 'state') NULL,
  INDEX idx_cvt_tag_version (tag_id, card_version_id),
  INDEX idx_cvt_version (card_version_id),
  INDEX idx_cvt_version_mode (card_version_id, mode),
  CONSTRAINT fk_cvt_version FOREIGN KEY (card_version_id) REFERENCES cards(id) ON DELETE CASCADE,
  CONSTRAINT fk_cvt_tag FOREIGN KEY (tag_id) REFERENCES tags(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS counter_overrides (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  attack_card_version_id BIGINT UNSIGNED NOT NULL,
  reaction_card_version_id BIGINT UNSIGNED NULL,
  outcome ENUM('negate', 'evade', 'reduce', 'ineffective', 'note') NOT NULL,
  note TEXT NOT NULL,
  INDEX idx_co_attack (attack_card_version_id),
  CONSTRAINT fk_co_attack FOREIGN KEY (attack_card_version_id) REFERENCES cards(id) ON DELETE CASCADE,
  CONSTRAINT fk_co_reaction FOREIGN KEY (reaction_card_version_id) REFERENCES cards(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ============================================================
-- 3. 編集コンテンツ系
-- ============================================================

CREATE TABLE IF NOT EXISTS megami_editorials (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  variant_id BIGINT UNSIGNED NOT NULL,
  season_id BIGINT UNSIGNED NOT NULL,
  summary VARCHAR(255) NULL,
  counter_text TEXT NULL,
  usage_text TEXT NULL,
  win_condition TEXT NULL,
  avoid_actions_json JSON NULL,
  deck_check_json JSON NULL,
  card_notes_json JSON NULL,
  status ENUM('draft', 'published') NOT NULL DEFAULT 'draft',
  UNIQUE KEY uq_megami_ed (variant_id, season_id),
  CONSTRAINT fk_me_variant FOREIGN KEY (variant_id) REFERENCES megami_variants(id) ON DELETE CASCADE,
  CONSTRAINT fk_me_season FOREIGN KEY (season_id) REFERENCES seasons(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS card_editorials (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  card_slug VARCHAR(96) NOT NULL,
  season_id BIGINT UNSIGNED NOT NULL,
  summary VARCHAR(500) NULL,
  counter_text TEXT NULL,
  usage_text TEXT NULL,
  status ENUM('draft', 'published') NOT NULL DEFAULT 'draft',
  UNIQUE KEY uq_card_ed (card_slug, season_id),
  CONSTRAINT fk_ce_season FOREIGN KEY (season_id) REFERENCES seasons(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS rulings (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  card_slug VARCHAR(96) NULL,
  question TEXT NOT NULL,
  answer TEXT NOT NULL,
  source_url VARCHAR(255) NULL,
  INDEX idx_rulings_card (card_slug)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS card_updates (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  card_slug VARCHAR(96) NOT NULL,
  season_id BIGINT UNSIGNED NOT NULL,
  note TEXT NOT NULL,
  INDEX idx_cu_card_season (card_slug, season_id),
  CONSTRAINT fk_cu_season FOREIGN KEY (season_id) REFERENCES seasons(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ============================================================
-- 4. UGC系
-- ============================================================

CREATE TABLE IF NOT EXISTS users (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  name VARCHAR(64) NOT NULL,
  email VARCHAR(255) NULL,
  password_hash VARCHAR(255) NULL,
  provider VARCHAR(32) NOT NULL,
  provider_id VARCHAR(128) NOT NULL,
  avatar_url VARCHAR(255) NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  UNIQUE KEY uq_users_email (email),
  UNIQUE KEY uq_users_provider (provider, provider_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS posts (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  user_id BIGINT UNSIGNED NOT NULL,
  post_type ENUM('deck', 'sanjitsu') NOT NULL,
  format ENUM('kigen', 'kanzen', 'koten') NOT NULL,
  season_id BIGINT UNSIGNED NOT NULL,
  title VARCHAR(200) NOT NULL,
  body TEXT NOT NULL,
  deck JSON NULL,
  sanjitsu JSON NULL,
  style_tags JSON NULL,
  status ENUM('published', 'hidden') NOT NULL DEFAULT 'published',
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  INDEX idx_posts_format_season (format, season_id, status),
  INDEX idx_posts_type (post_type, created_at),
  CONSTRAINT fk_posts_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
  CONSTRAINT fk_posts_season FOREIGN KEY (season_id) REFERENCES seasons(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS post_variants (
  post_id BIGINT UNSIGNED NOT NULL,
  variant_id BIGINT UNSIGNED NOT NULL,
  role ENUM('self', 'opponent') NOT NULL,
  PRIMARY KEY (post_id, variant_id, role),
  INDEX idx_pv_variant (variant_id, role),
  CONSTRAINT fk_pv_post FOREIGN KEY (post_id) REFERENCES posts(id) ON DELETE CASCADE,
  CONSTRAINT fk_pv_variant FOREIGN KEY (variant_id) REFERENCES megami_variants(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS post_ratings (
  post_id BIGINT UNSIGNED NOT NULL,
  user_id BIGINT UNSIGNED NOT NULL,
  score TINYINT NOT NULL DEFAULT 1,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (post_id, user_id),
  CONSTRAINT fk_pr_post FOREIGN KEY (post_id) REFERENCES posts(id) ON DELETE CASCADE,
  CONSTRAINT fk_pr_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS post_comments (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  post_id BIGINT UNSIGNED NOT NULL,
  user_id BIGINT UNSIGNED NOT NULL,
  body TEXT NOT NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  INDEX idx_pc_post (post_id, created_at),
  CONSTRAINT fk_pc_post FOREIGN KEY (post_id) REFERENCES posts(id) ON DELETE CASCADE,
  CONSTRAINT fk_pc_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS post_bookmarks (
  post_id BIGINT UNSIGNED NOT NULL,
  user_id BIGINT UNSIGNED NOT NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (post_id, user_id),
  CONSTRAINT fk_pb_post FOREIGN KEY (post_id) REFERENCES posts(id) ON DELETE CASCADE,
  CONSTRAINT fk_pb_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ============================================================
-- 5. ツール系
-- ============================================================

CREATE TABLE IF NOT EXISTS simulator_shares (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  token VARCHAR(64) NOT NULL,
  state JSON NOT NULL,
  image_path VARCHAR(255) NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE KEY uq_sim_token (token)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS page_views (
  item_type ENUM('card', 'megami') NOT NULL,
  item_slug VARCHAR(96) NOT NULL,
  view_count BIGINT UNSIGNED NOT NULL DEFAULT 1,
  last_viewed_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (item_type, item_slug),
  INDEX idx_pv_count (view_count DESC, last_viewed_at DESC)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ============================================================
-- 6. 公開投稿・三拾一捨・攻略記事（API 永続化用）
-- ============================================================

CREATE TABLE IF NOT EXISTS community_posts (
  id VARCHAR(64) PRIMARY KEY,
  user_id VARCHAR(64) NOT NULL,
  author_name VARCHAR(64) NOT NULL,
  post_type ENUM('deck', 'sanjitsu') NOT NULL,
  format ENUM('kigen', 'kanzen', 'koten') NOT NULL,
  season_code VARCHAR(64) NOT NULL,
  title VARCHAR(200) NOT NULL,
  body TEXT NOT NULL,
  self_variants JSON NOT NULL,
  opponent_variants JSON NOT NULL,
  deck_json JSON NULL,
  variations_json JSON NULL,
  sanjitsu_json JSON NULL,
  style_tags JSON NULL,
  references_json JSON NULL,
  forked_from_id VARCHAR(64) NULL,
  created_at DATE NOT NULL,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  INDEX idx_cp_type_created (post_type, created_at DESC),
  INDEX idx_cp_user (user_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS community_post_comments (
  id VARCHAR(64) PRIMARY KEY,
  post_id VARCHAR(64) NOT NULL,
  user_id VARCHAR(64) NOT NULL,
  author_name VARCHAR(64) NOT NULL,
  body TEXT NOT NULL,
  created_at VARCHAR(32) NOT NULL,
  INDEX idx_cpc_post (post_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS community_post_ratings (
  post_id VARCHAR(64) NOT NULL,
  user_id VARCHAR(64) NOT NULL,
  PRIMARY KEY (post_id, user_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS community_post_bookmarks (
  post_id VARCHAR(64) NOT NULL,
  user_id VARCHAR(64) NOT NULL,
  PRIMARY KEY (post_id, user_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS community_articles (
  id VARCHAR(64) PRIMARY KEY,
  user_id VARCHAR(64) NOT NULL,
  author_name VARCHAR(64) NOT NULL,
  category VARCHAR(32) NOT NULL,
  format ENUM('kigen', 'kanzen', 'koten') NOT NULL,
  season_code VARCHAR(64) NOT NULL,
  title VARCHAR(200) NOT NULL,
  body_html MEDIUMTEXT NOT NULL,
  related_variants JSON NOT NULL,
  references_json JSON NULL,
  created_at DATE NOT NULL,
  updated_at DATE NULL,
  INDEX idx_ca_created (created_at DESC),
  INDEX idx_ca_user (user_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS community_article_comments (
  id VARCHAR(64) PRIMARY KEY,
  article_id VARCHAR(64) NOT NULL,
  user_id VARCHAR(64) NOT NULL,
  author_name VARCHAR(64) NOT NULL,
  body TEXT NOT NULL,
  created_at VARCHAR(32) NOT NULL,
  INDEX idx_cac_article (article_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS community_article_ratings (
  article_id VARCHAR(64) NOT NULL,
  user_id VARCHAR(64) NOT NULL,
  PRIMARY KEY (article_id, user_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
