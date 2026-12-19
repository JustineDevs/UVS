import Image from "next/image";

const freebies = [
  [
    "Guitar Bag",
    "https://www.sweelee.ph/cdn/shop/files/products_2FKDA-03307_2FKDA-03307_1591252103400.jpg?v=1695376546&width=2048",
  ],
  [
    "Capo",
    "https://thumbs.static-thomann.de/thumb/padthumb600x600/pics/bdb/_56/564829/18712007_800.jpg",
  ],
  [
    "Set of strings",
    "https://m.media-amazon.com/images/I/61yJerswXQL._AC_SL1500_.jpg",
  ],
  [
    "Guitar Tuner",
    "https://img.lazcdn.com/g/p/e1dd17c09a1e2810603a1eef3640d96e.jpg_720x720q80.jpg",
  ],
  [
    "Guitar Strap",
    "https://jollymusic.com.ph/cdn/shop/products/DeviserStrapthumb.jpg?v=1631898137",
  ],
  [
    "Allen Wrench",
    "https://vertexpowertools.com/cdn/shop/files/stanley_hexagonal_allen_key_wrench_10_pcs-set_48edc1fd-c2a6-46f8-9ff1-2d6a596f44ed.png?v=1743063416",
  ],
  [
    "Guitar Picks",
    "https://cdn.retrostylemedia.co.uk/media/img_60f0221bed9a9.jpg",
  ],
  [
    "Chord Chart",
    "https://encrypted-tbn0.gstatic.com/images?q=tbn:ANd9GcRkuEo4tD4GTfp7-WqGbDQiAhTvLXDm6FxIxLHn9A4M1ytgjmZnNnZ6owao&s=10",
  ],
  ["Cable wire", "https://m.media-amazon.com/images/I/61EKBtQsQvL.jpg"],
] as const;

export function HomeHeroFreebies() {
  return (
    <section className="mt-7 p-0 sm:p-0" aria-labelledby="home-hero-freebies">
      <h2
        id="home-hero-freebies"
        className="font-headline text-lg font-extrabold uppercase tracking-tight text-primary"
      >
        Freebies
      </h2>
      <div
        className="mt-3 grid grid-cols-9 gap-x-1 sm:gap-x-2"
        aria-label="Freebies included with the guitar"
      >
        {freebies.map(([name, src]) => (
          <div key={name} className="min-w-0 text-center">
            <div className="relative mx-auto aspect-square w-full max-w-12 overflow-hidden rounded-md border border-outline-variant/70 bg-white p-1 sm:max-w-14 sm:p-1.5">
              <Image
                src={src}
                alt={name}
                fill
                sizes="(min-width: 640px) 56px, 48px"
                unoptimized
                className="object-contain object-center"
              />
            </div>
            <p
              className="mt-1 min-h-6 break-words text-[7px] font-semibold leading-[1.1] text-primary sm:text-[8px]"
              title={name}
            >
              {name}
            </p>
          </div>
        ))}
      </div>
    </section>
  );
}
