"""Original paint bounds in the controller sheets, independent of input rectangles."""

# The normal sheet has two short gutters. Center each 66px frame (including
# its bottom stroke) in a 69px slot before reflowing it into three rows.
NORMAL_TOPS = (145, 229, 313, 397, 479, 563, 647, 731, 812, 896)


def key_top(theme, index):
    return NORMAL_TOPS[index] if theme == 'n' else 143 + 84 * index
