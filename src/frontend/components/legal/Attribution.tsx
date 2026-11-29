import { Fragment } from 'react';

import { richLinks } from '@frontend/components/shared/rich-links';

// An address ends at whitespace or a closing quote; trailing sentence punctuation stays outside
const ADDRESS = /(https?:\/\/[^\s"”)]+)/g;
const TRAILING_PUNCTUATION = /[.,;:]+$/;

type AttributionProps = {
  text: string;
  /** Address of the text -> href to use instead (the visible text does not change) */
  links?: Record<string, string>;
};

/** An official attribution, reproduced exactly, with each web address turned into a link. */
export function Attribution({ text, links = {} }: AttributionProps) {
  return (
    <>
      {text.split(ADDRESS).map((part, index) => {
        // `split` with a capture group puts the addresses at the odd positions
        if (index % 2 === 0) return <Fragment key={index}>{part}</Fragment>;
        const address = part.replace(TRAILING_PUNCTUATION, '');
        const rest = part.slice(address.length);
        const Link = richLinks({ link: links[address] ?? address }).link;
        return (
          <Fragment key={index}>
            {Link(address)}
            {rest}
          </Fragment>
        );
      })}
    </>
  );
}
