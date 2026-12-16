/**
 * Translation keys required by shared site components. The consuming site's
 * root i18n.json supplies their text; this contract travels with mounted src.
 */
export type SiteI18nText = Record<
  | 'edit.cloud-ide'
  | 'edit.source'
  | 'api.reference'
  | 'copy-button.copy'
  | 'copy-button.copy-content'
  | 'copy-button.copied'
  | 'copy-button.error'
  | 'homepage.footer.license'
  | 'css-api.property.initial_value'
  | 'css-api.property.applies_to'
  | 'css-api.property.inherited'
  | 'css-api.property.animatable'
  | 'css-api.property.percentages'
  | 'css-api.property.value_yes'
  | 'css-api.property.value_no'
  | 'css-api.property.value_see-notes'
  | 'version_number'
  | 'docs_repo_branch'
  | 'docs_link'
  | 'release_blog'
  | 'all_versions'
  | 'version.archived'
  | 'version.latest-guide'
  | 'version.latest-docs'
  | 'version.current-guide-series'
  | 'version.guide-examples-sdk'
  | 'version.releases'
  | 'version.current-docs'
  | 'rspeedy.migration.notice'
  | 'rspeedy.migration.action'
  | 'sdk.since.released'
  | 'sdk.since.tooltip'
  | 'sdk.since.ahead'
  | 'sdk.since.description'
  | 'sdk.since.releases'
  | 'learn.gallery'
  | 'learn.product-detail',
  Record<string, string>
>;
