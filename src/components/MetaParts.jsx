import React from 'react';

// Joins the non-empty parts of a metadata line with a styled pipe. In the
// uppercase meta styles a plain "|" character reads as a capital I.
const MetaParts = ({ parts }) =>
  parts.filter(Boolean).map((part, index) => (
    <React.Fragment key={index}>
      {index > 0 && <span className="meta-sep">|</span>}
      {part}
    </React.Fragment>
  ));

export default MetaParts;
