import { useEffect, useRef } from "react";
import { thumbImg } from '../../utils/thumbnails'

const couponToOffer = (coupon) => ({
  code: coupon.code,
  title:
    coupon.type === "Percentage"
      ? `${coupon.value}% OFF`
      : `Rs.${coupon.value} OFF`,
  text: coupon.minimum_order
    ? `Use on orders above Rs.${coupon.minimum_order}.`
    : "Limited period offer.",
  image: coupon.metadata?.image || "",
});

function OffersDiscounts({ content, coupons, onShowServices }) {
  const scrollRef = useRef(null);

  const offers = coupons?.length ? coupons.map(couponToOffer) : [];

  // Manual Scroll
  const scrollOffers = (direction) => {
    const row = scrollRef.current;
    if (!row) return;

    const card = row.firstElementChild;
    if (!card) return;

    const scrollAmount = card.offsetWidth + 16;

    row.scrollBy({
      left: direction * scrollAmount,
      behavior: "smooth",
    });
  };

  // Auto Slider
  useEffect(() => {
    const row = scrollRef.current;

    if (!row || offers.length <= 1) return;

    const card = row.firstElementChild;
    if (!card) return;

    const scrollAmount = card.offsetWidth + 16;

    const interval = setInterval(() => {
      const maxScroll = row.scrollWidth - row.clientWidth;

      if (row.scrollLeft + scrollAmount >= maxScroll) {
        row.scrollTo({
          left: 0,
          behavior: "smooth",
        });
      } else {
        row.scrollBy({
          left: scrollAmount,
          behavior: "smooth",
        });
      }
    }, 3500);

    return () => clearInterval(interval);
  }, [offers.length]);

  if (!offers.length) return null;

  return (
    <section className="mx-auto max-w-7xl overflow-x-hidden px-4 py-8 sm:px-5 sm:py-12 lg:px-8">
      {/* Heading */}
      <div className="mb-5 w-full min-w-0 sm:mb-6">
        <span className="inline-flex items-center gap-1.5 rounded-full bg-[#67B529]/15 px-3.5 py-1 text-xs font-bold uppercase tracking-widest text-[#3B7712] mb-2 shadow-2xs">
          <span className="h-1.5 w-1.5 rounded-full bg-[#3F7D17]"></span>
          {content?.subtitle || "Exclusive Deals"}
        </span>

        <div className="flex w-full min-w-0 flex-row items-center justify-between gap-3">
          <h2 className="min-w-0 flex-1 text-xl font-black leading-tight tracking-tight text-[#003F86] sm:text-2xl lg:text-[26px]">
            {content?.title || "Offers & Discounts"}
          </h2>
          {onShowServices && (
            <button
              onClick={onShowServices}
              type="button"
              className="inline-flex shrink-0 items-center gap-1.5 rounded-full bg-[#3F7D17] px-3.5 py-1.5 text-xs font-extrabold text-white shadow-md transition duration-200 hover:bg-[#579c21] hover:scale-105 sm:px-5 sm:py-2 md:text-sm"
            >
              <span>View All</span>
              <span>→</span>
            </button>
          )}
        </div>
      </div>

      <div className={`relative w-full min-w-0 max-w-full ${offers.length > 1 ? 'lg:px-12' : ''}`}>
        {/* Left Arrow */}
        {offers.length > 1 && (
          <button
            onClick={() => scrollOffers(-1)}
            aria-label="Previous"
            className="absolute -left-3 top-1/2 z-20 hidden h-11 w-11 -translate-y-1/2 items-center justify-center bg-transparent text-[#003F86] transition hover:-translate-x-0.5 hover:text-[#67B529] lg:flex"
          >
            <svg
              xmlns="http://www.w3.org/2000/svg"
              width="30"
              height="30"
              fill="none"
              viewBox="0 0 24 24"
              stroke="currentColor"
              strokeWidth="2.2"
            >
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                d="M20 12H4m6-6-6 6 6 6"
              />
            </svg>
          </button>
        )}

        {/* Cards */}
        <div
          ref={scrollRef}
          className="flex w-full min-w-0 max-w-full snap-x snap-mandatory gap-3 overflow-x-auto scroll-smooth pb-2 sm:gap-5 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
        >
          {offers.map((offer) => (
            <article
              key={offer.code}
              className="group relative h-38 w-[250px] max-w-[78vw] flex-none snap-start overflow-hidden rounded-2xl shadow-lg sm:h-[170px] sm:w-[320px] sm:max-w-none sm:rounded-2xl lg:h-[176px] lg:w-[calc((100%-2.5rem)/3)]"
            >
              {/* Background */}
              {offer.image ? (
              <img decoding="async"
                src={offer.image} {...thumbImg(offer.image, 640)}
                alt={offer.title}
                loading="lazy"
                className="absolute inset-0 h-full w-full object-cover transition duration-500 group-hover:scale-110"
              />
              ) : null}

              {/* Overlay */}
              <div className="absolute inset-0 bg-gradient-to-r from-[#003F86]/95 via-[#003F86]/75 to-[#67B529]/55"></div>

              {/* Decorative Circle */}
              <div className="absolute -right-8 -top-8 h-28 w-28 rounded-full bg-white/10"></div>

              <div className="absolute -bottom-10 -left-10 h-36 w-36 rounded-full bg-[#67B529]/20 blur-2xl"></div>

              {/* Content */}
              <div className="relative flex h-full flex-col justify-end gap-1 p-3.5 sm:gap-1 sm:p-4">
                <div className="inline-flex w-fit max-w-full truncate rounded-full bg-[#3F7D17] px-3 py-0.5 text-[10px] font-bold tracking-wider text-white shadow sm:px-3.5 sm:text-xs">
                  {offer.code}
                </div>

                <h3 className="truncate text-lg font-bold text-white sm:text-xl">
                  {offer.title}
                </h3>

                <p className="line-clamp-2 text-xs leading-5 text-white/90 sm:text-sm sm:leading-5">
                  {offer.text}
                </p>

                <button className="mt-1 w-fit rounded-lg bg-white px-4 py-1.5 text-xs font-semibold text-[#003F86] transition hover:bg-[#67B529] hover:text-white sm:px-4 sm:py-1.5 sm:text-sm">
                  Redeem Offer
                </button>
              </div>
            </article>
          ))}
        </div>

        {/* Right Arrow */}
        {offers.length > 1 && (
          <button
            onClick={() => scrollOffers(1)}
            aria-label="Next"
            className="absolute -right-3 top-1/2 z-20 hidden h-11 w-11 -translate-y-1/2 items-center justify-center bg-transparent text-[#003F86] transition hover:translate-x-0.5 hover:text-[#67B529] lg:flex"
          >
            <svg
              xmlns="http://www.w3.org/2000/svg"
              width="30"
              height="30"
              fill="none"
              viewBox="0 0 24 24"
              stroke="currentColor"
              strokeWidth="2.2"
            >
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                d="M4 12h16m-6-6 6 6-6 6"
              />
            </svg>
          </button>
        )}
      </div>
    </section>
  );
}

export default OffersDiscounts;