import { RefreshImage } from "./refreshImage";
import { MediaPlayer } from "./mediaPlayer";
import { PhotoDate } from "./photoDate";
import { RoomClimatePanel } from "./roomClimatePanel";
import { Photo as PhotoType } from "@/actions/photos.action";
import getLogger from "@/utils/logger";
import PhotoSkeleton from './photoSkeleton';
import { RedirectToHome } from './redirectToHome';
import { PhotoRating } from './photoRating';
import { WeatherForecast } from './weatherForecast';

type Props = {
    currentIndex: number;
    token?: string;
    sid?: string;
    photos: PhotoType[]
  };

export const Photo = async ({currentIndex, token, sid, photos}: Props) => {
  const logger = getLogger();
  if (photos.length > 0 && currentIndex <= photos.length - 1){
    logger.info(`${currentIndex}/${photos.length} ${photos[currentIndex].name}`);
    const src = `/api/thumbnail?cache_key=${encodeURIComponent(photos[currentIndex].cache_key)}`;
    const nextIndex = currentIndex + 1 > photos.length -1 ? 0 : currentIndex + 1;
    const nextSrc = photos[nextIndex]
      ? `/api/thumbnail?cache_key=${encodeURIComponent(photos[nextIndex].cache_key)}`
      : undefined;
    const datePhoto = photos[currentIndex].time * 1000;
    
    return <div className="relative h-screen">
      <RefreshImage nextIndex={nextIndex} src={src} nextSrc={nextSrc}/>
      <PhotoRating photoId={photos[currentIndex].id} initialRating={photos[currentIndex].rating} nextIndex={nextIndex} />
      <MediaPlayer nextIndex={nextIndex} />
      <PhotoDate datePhoto={datePhoto} />
      <WeatherForecast />
      <RoomClimatePanel />
    </div>;
  }
  logger.info(`#no photos?! ${currentIndex}/${photos.length} - sid: ${sid} - token: ${token}`);
  return <RedirectToHome />;
}
