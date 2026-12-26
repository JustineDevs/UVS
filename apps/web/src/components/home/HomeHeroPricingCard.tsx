type HomeHeroPricingCardProps = {
  price: number;
};

export function HomeHeroPricingCard({ price }: HomeHeroPricingCardProps) {
  return (
    <div className="w-fit bg-transparent p-0 text-black italic max-[379px]:w-full">
      <p className="font-mono text-[0.65rem] font-bold uppercase tracking-[0.18em] text-black/80">
        Best seller price
      </p>
      <p className="mt-1 font-headline text-5xl font-extrabold leading-none tracking-tight max-[379px]:text-4xl sm:text-6xl">
        ₱{price.toLocaleString("en-PH")}
      </p>
    </div>
  );
}
