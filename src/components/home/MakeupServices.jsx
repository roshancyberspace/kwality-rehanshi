import ServiceShowcaseSection from './ServiceShowcaseSection'
import { selectSectionServices, serviceToCard } from './serviceSectionUtils'

function MakeupServices({ content, onOpenServiceDetails, onShowServices, services }) {
  const items = selectSectionServices({
    // Makeup lives inside the women's salon category: pick those packages by name so this row differs from Salon.
    categorySlugs: ['womens-salon-spa', 'makeup', 'bridal', 'beauty'],
    content,
    excludeSlugs: ['ac-appliance', 'ac', 'cleaning', 'electrician', 'plumber', 'carpenter', 'painting'],
    fallbackKeywords: ['makeup', 'bridal', 'hairstyling', 'hair styling', 'draping', 'mehndi', 'mehdi'],
    matchAll: true,
    packagesOnly: true,
    limit: 8,
    services,
  }).map(serviceToCard)

  if (!items?.length) return null

  return (
    <ServiceShowcaseSection
      eyebrow="Makeup services"
      items={items}
      onExplore={onShowServices}
      onItemSelect={onOpenServiceDetails}
      title={content?.title || 'Makeup and styling for every occasion'}
    />
  )
}

export default MakeupServices
