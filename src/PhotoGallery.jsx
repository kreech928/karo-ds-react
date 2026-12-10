import Carousel from './Carousel'
import { t, usePreferences } from './preferences'
import './photo-gallery.css'

const photos = [
  {
    file: 'hyundai-i20-karo-bez-l.jpg',
    kind: 'car',
    width: 1280,
    height: 853,
    title: 'Hyundai i20 w barwach Karo',
    alt: 'Czarno-różowy Hyundai i20 z logo Karo, widoczny z boku, z przodu i z tyłu.',
  },
  {
    file: 'logo-karo-poziome.jpg',
    kind: 'wordmark',
    width: 1280,
    height: 511,
    title: 'Logo Karo',
    alt: 'Napis KARO SZKOŁA JAZDY z różową koroną na białym tle.',
  },
  {
    file: 'logo-karo-okragle.jpg',
    kind: 'badge',
    width: 1254,
    height: 1254,
    title: 'Okrągłe logo Karo',
    alt: 'Napis KARO SZKOŁA JAZDY w różowym okręgu na czarnym tle.',
  },
]

const labels = {
  track: 'Samochód i logo Karo',
  previous: 'Poprzedni slajd',
  next: 'Następny slajd',
  item: 'Slajd {step}: {title}',
  position: 'Slajd {step} z {total}',
}

export default function PhotoGallery() {
  usePreferences()
  return (
    <section className="section photo-gallery" aria-labelledby="gallery-title">
      <div className="section-heading"><h2 id="gallery-title">{t('Galeria zdjęć')}</h2></div>
      <Carousel items={photos} labels={labels} renderSlide={({ file, kind, width, height, title, alt }) => (
        <figure className="gallery-slide" key={file}>
          <div className="gallery-media" data-kind={kind}>
            <img src={'/gallery/' + file} alt={t(alt)} width={width} height={height} loading="lazy" decoding="async" />
          </div>
          <figcaption>{t(title)}</figcaption>
        </figure>
      )} />
    </section>
  )
}
