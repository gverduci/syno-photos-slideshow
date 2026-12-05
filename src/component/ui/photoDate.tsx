"use client";

import { useState, useEffect } from 'react';
import TimeAgo from 'javascript-time-ago';
import en from 'javascript-time-ago/locale/en';

TimeAgo.addLocale(en);

type Props = {
  datePhoto: number; // timestamp in milliseconds
};

export const PhotoDate = ({ datePhoto }: Props) => {
  const [ago, setAgo] = useState('');

  useEffect(() => {
    const timeAgo = new TimeAgo('en');
    setAgo(timeAgo.format(new Date(datePhoto)));
  }, [datePhoto]);

  return (
    <div className="absolute right-0 bottom-2 z-40 w-100 px-2 py-3 pr-2 text-right">
      <h2 className="text-white text-[3.0rem] font-bold">{ago}</h2>
    </div>
  );
};
